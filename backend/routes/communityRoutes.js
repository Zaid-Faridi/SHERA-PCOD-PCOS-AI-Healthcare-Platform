const express = require('express');
const mongoose = require('mongoose');
const { rateLimit } = require('express-rate-limit');
const router = express.Router();
const CommunityPost = require('../models/Community');
const User = require('../models/User');
const { verifyToken, optionalAuth, requireAdmin } = require('../middleware/auth');
const { validatePost, validateComment, validateReport } = require('../middleware/validation');

const AUTHORS = [
  { path: 'user', select: 'name' },
  { path: 'comments.user', select: 'name' }
];

const sameId = (a, b) => Boolean(a && b) && String(a) === String(b);

// Limits how much one account can post, comment and report
const writeLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => String(req.userId),
  message: { message: 'You are posting too quickly, please try again later' }
});

/** Loads who is asking, so responses can say what they may delete. */
const loadViewer = async (req, res, next) => {
  try {
    const user = req.userId && await User.findById(req.userId).select('role');
    req.viewer = { id: user?._id, isAdmin: user?.role === 'admin' };
    next();
  } catch (error) {
    next(error);
  }
};

// Malformed ids can never match, so treat them as not found
const checkIds = (req, res, next) => {
  const ids = [req.params.id, req.params.commentId].filter(id => id !== undefined);
  if (!ids.every(id => mongoose.isValidObjectId(id))) {
    return res.status(404).json({ message: 'Post not found' });
  }
  next();
};

/**
 * Shapes a populated post for the API. Only listed fields are returned: user
 * ids, who liked and who reported are never exposed. On an anonymous post the
 * author's own comments are anonymous too.
 */
const toPublicPost = (post, viewer = {}) => {
  const authorId = post.user?._id;
  const describe = (item, isAnonymous) => {
    const isOwner = sameId(item.user?._id, viewer.id);
    return {
      _id: item._id,
      user: { name: isAnonymous ? 'Anonymous' : item.user?.name || 'Former member' },
      content: item.content,
      createdAt: item.createdAt,
      isOwner,
      canDelete: isOwner || Boolean(viewer.isAdmin)
    };
  };

  return {
    ...describe(post, post.isAnonymous),
    title: post.title,
    category: post.category,
    tags: post.tags,
    isAnonymous: post.isAnonymous,
    likes: post.likes.length,
    liked: post.likes.some(id => sameId(id, viewer.id)),
    comments: post.comments.map(comment => describe(
      comment,
      comment.isAnonymous || (post.isAnonymous && sameId(comment.user?._id, authorId))
    ))
  };
};

const notFound = (res) => res.status(404).json({ message: 'Post not found' });

const serverError = (res, action, error) => {
  console.error(`${action} error:`, error);
  res.status(500).json({ message: 'Server error' });
};

const clamp = (value, min, max, fallback) => {
  const number = parseInt(value, 10);
  return Number.isNaN(number) ? fallback : Math.min(Math.max(number, min), max);
};

// @route   GET /api/community/posts
// @desc    Get community posts, newest first. Query: page, limit, category, search
// @access  Public
router.get('/posts', optionalAuth, loadViewer, async (req, res) => {
  try {
    const page = clamp(req.query.page, 1, 100000, 1);
    const limit = clamp(req.query.limit, 1, 50, 10);
    const { category, search } = req.query;

    const query = {};
    if (category && category !== 'All') {
      query.category = String(category);
    }
    if (typeof search === 'string' && search.trim()) {
      // Escaped so the text is matched literally
      const text = search.trim().slice(0, 100).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      query.$or = [{ title: new RegExp(text, 'i') }, { content: new RegExp(text, 'i') }];
    }

    const [posts, total] = await Promise.all([
      CommunityPost.find(query)
        .sort({ createdAt: -1, _id: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .populate(AUTHORS),
      CommunityPost.countDocuments(query)
    ]);

    res.json({
      posts: posts.map(post => toPublicPost(post, req.viewer)),
      total,
      totalPages: Math.ceil(total / limit),
      currentPage: page,
      canModerate: req.viewer.isAdmin
    });
  } catch (error) {
    serverError(res, 'Fetch posts', error);
  }
});

// @route   GET /api/community/posts/:id
// @desc    Get a single post by ID
// @access  Public
router.get('/posts/:id', checkIds, optionalAuth, loadViewer, async (req, res) => {
  try {
    const post = await CommunityPost.findById(req.params.id).populate(AUTHORS);
    if (!post) return notFound(res);
    res.json(toPublicPost(post, req.viewer));
  } catch (error) {
    serverError(res, 'Fetch post', error);
  }
});

// @route   POST /api/community/posts
// @desc    Create a new post
// @access  Private
router.post('/posts', verifyToken, writeLimiter, validatePost, loadViewer, async (req, res) => {
  try {
    const { title, content, category, tags, isAnonymous } = req.body;
    const post = await CommunityPost.create({
      user: req.userId,
      title,
      content,
      category,
      tags: tags || [],
      isAnonymous: isAnonymous || false
    });
    await post.populate(AUTHORS);
    res.status(201).json(toPublicPost(post, req.viewer));
  } catch (error) {
    serverError(res, 'Create post', error);
  }
});

// @route   DELETE /api/community/posts/:id
// @desc    Delete a post
// @access  Private (author or admin)
router.delete('/posts/:id', verifyToken, checkIds, loadViewer, async (req, res) => {
  try {
    const post = await CommunityPost.findById(req.params.id);
    if (!post) return notFound(res);
    if (!sameId(post.user, req.userId) && !req.viewer.isAdmin) {
      return res.status(403).json({ message: 'You cannot delete this post' });
    }
    await post.deleteOne();
    res.json({ message: 'Post removed' });
  } catch (error) {
    serverError(res, 'Delete post', error);
  }
});

// @route   POST /api/community/posts/:id/comments
// @desc    Add a comment to a post
// @access  Private
router.post('/posts/:id/comments', verifyToken, writeLimiter, checkIds, validateComment, loadViewer, async (req, res) => {
  try {
    const { content, isAnonymous } = req.body;
    const post = await CommunityPost.findByIdAndUpdate(
      req.params.id,
      { $push: { comments: { user: req.userId, content, isAnonymous: isAnonymous || false } } },
      { new: true }
    ).populate(AUTHORS);
    if (!post) return notFound(res);
    res.status(201).json(toPublicPost(post, req.viewer));
  } catch (error) {
    serverError(res, 'Add comment', error);
  }
});

// @route   DELETE /api/community/posts/:id/comments/:commentId
// @desc    Delete a comment and any reports about it
// @access  Private (comment author or admin)
router.delete('/posts/:id/comments/:commentId', verifyToken, checkIds, loadViewer, async (req, res) => {
  try {
    const { id, commentId } = req.params;
    const existing = await CommunityPost.findById(id);
    const comment = existing?.comments.id(commentId);
    if (!comment) return res.status(404).json({ message: 'Comment not found' });
    if (!sameId(comment.user, req.userId) && !req.viewer.isAdmin) {
      return res.status(403).json({ message: 'You cannot delete this comment' });
    }

    const post = await CommunityPost.findByIdAndUpdate(
      id,
      { $pull: { comments: { _id: commentId }, reports: { comment: commentId } } },
      { new: true }
    ).populate(AUTHORS);
    if (!post) return notFound(res);
    res.json(toPublicPost(post, req.viewer));
  } catch (error) {
    serverError(res, 'Delete comment', error);
  }
});

// @route   PUT /api/community/posts/:id/like
// @desc    Like or unlike a post
// @access  Private
router.put('/posts/:id/like', verifyToken, checkIds, async (req, res) => {
  try {
    const options = { new: true, timestamps: false };
    const unliked = await CommunityPost.findOneAndUpdate(
      { _id: req.params.id, likes: req.userId },
      { $pull: { likes: req.userId } },
      options
    );
    const post = unliked || await CommunityPost.findByIdAndUpdate(
      req.params.id,
      { $addToSet: { likes: req.userId } },
      options
    );
    if (!post) return notFound(res);
    res.json({ likes: post.likes.length, liked: !unliked });
  } catch (error) {
    serverError(res, 'Like post', error);
  }
});

// @route   POST /api/community/posts/:id/report
// @desc    Report a post, or one of its comments, to the admins
// @access  Private
router.post('/posts/:id/report', verifyToken, writeLimiter, checkIds, validateReport, async (req, res) => {
  try {
    const { reason, commentId } = req.body;
    const post = await CommunityPost.findById(req.params.id);
    if (!post) return notFound(res);
    if (commentId && !post.comments.id(commentId)) {
      return res.status(404).json({ message: 'Comment not found' });
    }

    // One report per person for each post or comment; repeats change nothing
    const comment = commentId || null;
    await CommunityPost.updateOne(
      { _id: post._id, reports: { $not: { $elemMatch: { user: req.userId, comment } } } },
      { $push: { reports: { user: req.userId, comment, reason } } },
      { timestamps: false }
    );
    res.status(201).json({ message: 'Report received' });
  } catch (error) {
    serverError(res, 'Report post', error);
  }
});

// @route   GET /api/community/reports
// @desc    Posts with open reports. Anonymous authors and reporters stay hidden
// @access  Private (admin)
router.get('/reports', verifyToken, requireAdmin, loadViewer, async (req, res) => {
  try {
    const posts = await CommunityPost.find({ 'reports.0': { $exists: true } })
      .sort({ createdAt: -1 })
      .limit(100)
      .populate(AUTHORS);

    res.json(posts.map(post => ({
      post: toPublicPost(post, req.viewer),
      reports: post.reports
        // A reported comment may since have gone with its author's account
        .filter(report => !report.comment || post.comments.id(report.comment))
        .map(report => ({ commentId: report.comment, reason: report.reason, createdAt: report.createdAt }))
    })).filter(item => item.reports.length > 0));
  } catch (error) {
    serverError(res, 'Fetch reports', error);
  }
});

// @route   DELETE /api/community/posts/:id/reports
// @desc    Dismiss all reports on a post and keep the post
// @access  Private (admin)
router.delete('/posts/:id/reports', verifyToken, requireAdmin, checkIds, async (req, res) => {
  try {
    const post = await CommunityPost.findByIdAndUpdate(
      req.params.id,
      { $set: { reports: [] } },
      { timestamps: false }
    );
    if (!post) return notFound(res);
    res.json({ message: 'Reports dismissed' });
  } catch (error) {
    serverError(res, 'Dismiss reports', error);
  }
});

// @route   GET /api/community/user/posts
// @desc    Get all posts by the logged in user
// @access  Private
router.get('/user/posts', verifyToken, loadViewer, async (req, res) => {
  try {
    const posts = await CommunityPost.find({ user: req.userId })
      .sort({ createdAt: -1 })
      .populate(AUTHORS);
    res.json(posts.map(post => toPublicPost(post, req.viewer)));
  } catch (error) {
    serverError(res, 'Fetch user posts', error);
  }
});

module.exports = router;
