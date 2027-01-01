const mongoose = require('mongoose');

const CATEGORIES = ['General', 'Questions', 'Success Stories', 'Support', 'Lifestyle', 'Treatment'];
const REPORT_REASONS = ['Harassment or abuse', 'Dangerous medical advice', 'Spam or advertising', 'Private information', 'Other'];

const CommunityPostSchema = new mongoose.Schema({
  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  title: {
    type: String,
    required: true,
    trim: true,
    maxlength: 100
  },
  content: {
    type: String,
    required: true
  },
  category: {
    type: String,
    required: true,
    enum: CATEGORIES
  },
  likes: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  }],
  comments: [{
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    content: {
      type: String,
      required: true
    },
    isAnonymous: {
      type: Boolean,
      default: false
    },
    createdAt: {
      type: Date,
      default: Date.now
    }
  }],
  // Open reports for admins to review. `comment` is null when the post itself is reported
  reports: [{
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    comment: {
      type: mongoose.Schema.Types.ObjectId,
      default: null
    },
    reason: {
      type: String,
      required: true,
      enum: REPORT_REASONS
    },
    createdAt: {
      type: Date,
      default: Date.now
    }
  }],
  tags: [{
    type: String
  }],
  isAnonymous: {
    type: Boolean,
    default: false
  }
}, {
  timestamps: true
});

module.exports = mongoose.model('CommunityPost', CommunityPostSchema);
module.exports.CATEGORIES = CATEGORIES;
module.exports.REPORT_REASONS = REPORT_REASONS;
