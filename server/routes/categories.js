const express = require('express');
const { body, param, validationResult } = require('express-validator');
const { Category } = require('../models');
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

// Get all categories
router.get('/', async (req, res) => {
  try {
    const categories = await Category.findAll();
    
    res.json({
      success: true,
      data: categories
    });
  } catch (error) {
    console.error('Get categories error:', error);
    res.status(500).json({
      error: 'Failed to retrieve categories',
      message: error.message
    });
  }
});

// Get category by ID
router.get('/:id',
  [param('id').isUUID().withMessage('Valid category ID required')],
  handleValidationErrors,
  async (req, res) => {
    try {
      const category = await Category.findById(req.params.id);
      
      if (!category) {
        return res.status(404).json({ error: 'Category not found' });
      }

      res.json({
        success: true,
        data: category
      });
    } catch (error) {
      console.error('Get category error:', error);
      res.status(500).json({
        error: 'Failed to retrieve category',
        message: error.message
      });
    }
  }
);

// Create new category (admin only)
router.post('/',
  requireRole('admin'),
  [
    body('name').trim().isLength({ min: 1, max: 100 }).withMessage('Name must be 1-100 characters'),
    body('description').optional().trim().isLength({ max: 500 }).withMessage('Description must be less than 500 characters'),
    body('color').optional().matches(/^#[0-9A-F]{6}$/i).withMessage('Color must be a valid hex color')
  ],
  handleValidationErrors,
  async (req, res) => {
    try {
      const { name, description, color } = req.body;
      
      // Check if category with same name exists
      const existingCategory = await Category.findByName(name);
      if (existingCategory) {
        return res.status(409).json({
          error: 'Category already exists',
          message: 'A category with this name already exists'
        });
      }

      const category = await Category.create({
        name,
        description,
        color: color || '#6B7280'
      });

      res.status(201).json({
        success: true,
        message: 'Category created successfully',
        data: category
      });
    } catch (error) {
      console.error('Create category error:', error);
      res.status(500).json({
        error: 'Failed to create category',
        message: error.message
      });
    }
  }
);

// Update category (admin only)
router.put('/:id',
  requireRole('admin'),
  [
    param('id').isUUID().withMessage('Valid category ID required'),
    body('name').optional().trim().isLength({ min: 1, max: 100 }).withMessage('Name must be 1-100 characters'),
    body('description').optional().trim().isLength({ max: 500 }).withMessage('Description must be less than 500 characters'),
    body('color').optional().matches(/^#[0-9A-F]{6}$/i).withMessage('Color must be a valid hex color')
  ],
  handleValidationErrors,
  async (req, res) => {
    try {
      const category = await Category.findById(req.params.id);
      
      if (!category) {
        return res.status(404).json({ error: 'Category not found' });
      }

      // Check if new name conflicts with existing category
      if (req.body.name && req.body.name !== category.name) {
        const existingCategory = await Category.findByName(req.body.name);
        if (existingCategory) {
          return res.status(409).json({
            error: 'Category name already exists',
            message: 'A category with this name already exists'
          });
        }
      }

      const updatedCategory = await category.update(req.body);

      res.json({
        success: true,
        message: 'Category updated successfully',
        data: updatedCategory
      });
    } catch (error) {
      console.error('Update category error:', error);
      res.status(500).json({
        error: 'Failed to update category',
        message: error.message
      });
    }
  }
);

// Delete category (admin only)
router.delete('/:id',
  requireRole('admin'),
  [param('id').isUUID().withMessage('Valid category ID required')],
  handleValidationErrors,
  async (req, res) => {
    try {
      const category = await Category.findById(req.params.id);
      
      if (!category) {
        return res.status(404).json({ error: 'Category not found' });
      }

      // Check if category has tickets
      const ticketCount = await category.getTicketCount();
      if (ticketCount > 0) {
        return res.status(400).json({
          error: 'Cannot delete category',
          message: `Category has ${ticketCount} associated tickets. Please reassign or close these tickets first.`
        });
      }

      await category.deactivate();

      res.json({
        success: true,
        message: 'Category deleted successfully'
      });
    } catch (error) {
      console.error('Delete category error:', error);
      res.status(500).json({
        error: 'Failed to delete category',
        message: error.message
      });
    }
  }
);

module.exports = router;