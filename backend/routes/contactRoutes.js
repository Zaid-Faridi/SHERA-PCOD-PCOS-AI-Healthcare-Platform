const express = require('express');
const mongoose = require('mongoose');
const { rateLimit } = require('express-rate-limit');
const router = express.Router();
const ContactMessage = require('../models/ContactMessage');
const { verifyToken, optionalAuth, requireAdmin } = require('../middleware/auth');
const { validateContact } = require('../middleware/validation');

const contactLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 5,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: 'Too many messages sent, please try again later' }
});

// @route   POST /api/contact
// @desc    Send a message to the admins
// @access  Public
router.post('/', contactLimiter, optionalAuth, validateContact, async (req, res) => {
  try {
    const { name, email, message } = req.body;
    await ContactMessage.create({ user: req.userId || null, name, email, message });
    res.status(201).json({ message: 'Message received' });
  } catch (error) {
    console.error('Contact message error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// @route   GET /api/contact
// @desc    Read messages, newest first
// @access  Private (admin)
router.get('/', verifyToken, requireAdmin, async (req, res) => {
  try {
    res.json(await ContactMessage.find().select('-user').sort({ createdAt: -1 }).limit(100));
  } catch (error) {
    console.error('Fetch contact messages error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// @route   DELETE /api/contact/:id
// @desc    Delete a message once it has been handled
// @access  Private (admin)
router.delete('/:id', verifyToken, requireAdmin, async (req, res) => {
  try {
    const deleted = mongoose.isValidObjectId(req.params.id) && await ContactMessage.findByIdAndDelete(req.params.id);
    if (!deleted) return res.status(404).json({ message: 'Message not found' });
    res.json({ message: 'Message deleted' });
  } catch (error) {
    console.error('Delete contact message error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

module.exports = router;
