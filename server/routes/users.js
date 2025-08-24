const express = require('express');
const { query, param, validationResult } = require('express-validator');
const { User } = require('../models');
const { requireRole } = require('../middleware/auth');

const router = express.Router();

// Middleware to handle validation errors
const handleValidationErrors = (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      error: 'Validation failed',
      details: errors.array()
    });
  }
  next();
};

// Get users with optional role filter
router.get('/',
  requireRole(['admin', 'agent']),
  [
    query('role').optional().isIn(['end-user', 'agent', 'admin']).withMessage('Invalid role')
  ],
  handleValidationErrors,
  async (req, res) => {
    try {
      const { role } = req.query;
      const users = await User.findAll(role);
      
      res.json({
        success: true,
        data: users
      });
    } catch (error) {
      console.error('Get users error:', error);
      res.status(500).json({
        error: 'Failed to retrieve users',
        message: error.message
      });
    }
  }
);

// Get user by ID
router.get('/:id',
  requireRole(['admin', 'agent']),
  [param('id').isUUID().withMessage('Valid user ID required')],
  handleValidationErrors,
  async (req, res) => {
    try {
      const user = await User.findById(req.params.id);
      
      if (!user) {
        return res.status(404).json({ error: 'User not found' });
      }

      res.json({
        success: true,
        data: user
      });
    } catch (error) {
      console.error('Get user error:', error);
      res.status(500).json({
        error: 'Failed to retrieve user',
        message: error.message
      });
    }
  }
);

// Get current user profile
router.get('/profile/me', async (req, res) => {
  try {
    const user = await User.findById(req.user.id);
    
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    res.json({
      success: true,
      data: user
    });
  } catch (error) {
    console.error('Get profile error:', error);
    res.status(500).json({
      error: 'Failed to retrieve profile',
      message: error.message
    });
  }
});

module.exports = router;