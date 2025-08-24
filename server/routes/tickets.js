const express = require('express');
const { body, param, query, validationResult } = require('express-validator');
const TicketLifecycleService = require('../services/TicketLifecycleService');
const { Ticket, Category, User } = require('../models');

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

// Create new ticket
router.post('/',
  [
    body('subject').trim().isLength({ min: 5, max: 500 }).withMessage('Subject must be 5-500 characters'),
    body('description').trim().isLength({ min: 10 }).withMessage('Description must be at least 10 characters'),
    body('categoryId').isUUID().withMessage('Valid category ID required'),
    body('priority').isIn(['low', 'medium', 'high', 'urgent']).withMessage('Invalid priority'),
    body('requesterId').isUUID().withMessage('Valid requester ID required')
  ],
  handleValidationErrors,
  async (req, res) => {
    try {
      const { subject, description, categoryId, priority, requesterId } = req.body;
      
      // Validate category exists
      const category = await Category.findById(categoryId);
      if (!category) {
        return res.status(400).json({ error: 'Category not found' });
      }

      const ticket = await TicketLifecycleService.createTicket({
        subject,
        description,
        categoryId,
        priority
      }, requesterId);

      res.status(201).json({
        success: true,
        message: 'Ticket created successfully',
        data: ticket
      });
    } catch (error) {
      console.error('Create ticket error:', error);
      res.status(500).json({
        error: 'Failed to create ticket',
        message: error.message
      });
    }
  }
);

// Get ticket by ID
router.get('/:id',
  [param('id').isUUID().withMessage('Valid ticket ID required')],
  handleValidationErrors,
  async (req, res) => {
    try {
      const ticket = await Ticket.findById(req.params.id, true);
      
      if (!ticket) {
        return res.status(404).json({ error: 'Ticket not found' });
      }

      // Get comments and lifecycle history
      const [comments, history] = await Promise.all([
        ticket.getComments(),
        TicketLifecycleService.getLifecycleHistory(ticket.id)
      ]);

      res.json({
        success: true,
        data: {
          ...ticket.toJSON(),
          comments,
          history
        }
      });
    } catch (error) {
      console.error('Get ticket error:', error);
      res.status(500).json({
        error: 'Failed to retrieve ticket',
        message: error.message
      });
    }
  }
);

// Get tickets with filters
router.get('/',
  [
    query('status').optional().isIn(['open', 'assigned', 'in-progress', 'resolved', 'closed']),
    query('priority').optional().isIn(['low', 'medium', 'high', 'urgent']),
    query('categoryId').optional().isUUID(),
    query('assignedTo').optional().isUUID(),
    query('requesterId').optional().isUUID(),
    query('page').optional().isInt({ min: 1 }).toInt(),
    query('limit').optional().isInt({ min: 1, max: 100 }).toInt()
  ],
  handleValidationErrors,
  async (req, res) => {
    try {
      const filters = {};
      const page = req.query.page || 1;
      const limit = req.query.limit || 20;

      // Build filters
      ['status', 'priority', 'categoryId', 'assignedTo', 'requesterId'].forEach(field => {
        if (req.query[field]) {
          filters[field] = req.query[field];
        }
      });

      const tickets = await Ticket.findAll(filters, page, limit);

      res.json({
        success: true,
        data: tickets,
        pagination: {
          page,
          limit,
          total: tickets.length
        }
      });
    } catch (error) {
      console.error('Get tickets error:', error);
      res.status(500).json({
        error: 'Failed to retrieve tickets',
        message: error.message
      });
    }
  }
);

// Assign ticket
router.post('/:id/assign',
  [
    param('id').isUUID().withMessage('Valid ticket ID required'),
    body('agentId').isUUID().withMessage('Valid agent ID required'),
    body('assignedBy').isUUID().withMessage('Valid user ID required')
  ],
  handleValidationErrors,
  async (req, res) => {
    try {
      const { agentId, assignedBy } = req.body;
      
      const ticket = await TicketLifecycleService.assignTicket(
        req.params.id,
        agentId,
        assignedBy
      );

      res.json({
        success: true,
        message: 'Ticket assigned successfully',
        data: ticket
      });
    } catch (error) {
      console.error('Assign ticket error:', error);
      res.status(400).json({
        error: 'Failed to assign ticket',
        message: error.message
      });
    }
  }
);

// Start work on ticket
router.post('/:id/start-work',
  [
    param('id').isUUID().withMessage('Valid ticket ID required'),
    body('agentId').isUUID().withMessage('Valid agent ID required')
  ],
  handleValidationErrors,
  async (req, res) => {
    try {
      const { agentId } = req.body;
      
      const ticket = await TicketLifecycleService.startWork(
        req.params.id,
        agentId
      );

      res.json({
        success: true,
        message: 'Work started on ticket',
        data: ticket
      });
    } catch (error) {
      console.error('Start work error:', error);
      res.status(400).json({
        error: 'Failed to start work on ticket',
        message: error.message
      });
    }
  }
);

// Resolve ticket
router.post('/:id/resolve',
  [
    param('id').isUUID().withMessage('Valid ticket ID required'),
    body('agentId').isUUID().withMessage('Valid agent ID required'),
    body('resolutionComment').optional().trim().isLength({ min: 1 })
  ],
  handleValidationErrors,
  async (req, res) => {
    try {
      const { agentId, resolutionComment } = req.body;
      
      const ticket = await TicketLifecycleService.resolveTicket(
        req.params.id,
        agentId,
        resolutionComment
      );

      res.json({
        success: true,
        message: 'Ticket resolved successfully',
        data: ticket
      });
    } catch (error) {
      console.error('Resolve ticket error:', error);
      res.status(400).json({
        error: 'Failed to resolve ticket',
        message: error.message
      });
    }
  }
);

// Close ticket
router.post('/:id/close',
  [
    param('id').isUUID().withMessage('Valid ticket ID required'),
    body('userId').isUUID().withMessage('Valid user ID required'),
    body('closeComment').optional().trim().isLength({ min: 1 })
  ],
  handleValidationErrors,
  async (req, res) => {
    try {
      const { userId, closeComment } = req.body;
      
      const ticket = await TicketLifecycleService.closeTicket(
        req.params.id,
        userId,
        closeComment
      );

      res.json({
        success: true,
        message: 'Ticket closed successfully',
        data: ticket
      });
    } catch (error) {
      console.error('Close ticket error:', error);
      res.status(400).json({
        error: 'Failed to close ticket',
        message: error.message
      });
    }
  }
);

// Reopen ticket
router.post('/:id/reopen',
  [
    param('id').isUUID().withMessage('Valid ticket ID required'),
    body('userId').isUUID().withMessage('Valid user ID required'),
    body('reopenComment').optional().trim().isLength({ min: 1 })
  ],
  handleValidationErrors,
  async (req, res) => {
    try {
      const { userId, reopenComment } = req.body;
      
      const ticket = await TicketLifecycleService.reopenTicket(
        req.params.id,
        userId,
        reopenComment
      );

      res.json({
        success: true,
        message: 'Ticket reopened successfully',
        data: ticket
      });
    } catch (error) {
      console.error('Reopen ticket error:', error);
      res.status(400).json({
        error: 'Failed to reopen ticket',
        message: error.message
      });
    }
  }
);

// Reassign ticket
router.post('/:id/reassign',
  [
    param('id').isUUID().withMessage('Valid ticket ID required'),
    body('newAgentId').isUUID().withMessage('Valid agent ID required'),
    body('reassignedBy').isUUID().withMessage('Valid user ID required'),
    body('reassignComment').optional().trim().isLength({ min: 1 })
  ],
  handleValidationErrors,
  async (req, res) => {
    try {
      const { newAgentId, reassignedBy, reassignComment } = req.body;
      
      const ticket = await TicketLifecycleService.reassignTicket(
        req.params.id,
        newAgentId,
        reassignedBy,
        reassignComment
      );

      res.json({
        success: true,
        message: 'Ticket reassigned successfully',
        data: ticket
      });
    } catch (error) {
      console.error('Reassign ticket error:', error);
      res.status(400).json({
        error: 'Failed to reassign ticket',
        message: error.message
      });
    }
  }
);

// Add comment to ticket
router.post('/:id/comments',
  [
    param('id').isUUID().withMessage('Valid ticket ID required'),
    body('userId').isUUID().withMessage('Valid user ID required'),
    body('comment').trim().isLength({ min: 1 }).withMessage('Comment cannot be empty'),
    body('isInternal').optional().isBoolean()
  ],
  handleValidationErrors,
  async (req, res) => {
    try {
      const { userId, comment, isInternal = false } = req.body;
      
      const ticket = await Ticket.findById(req.params.id);
      if (!ticket) {
        return res.status(404).json({ error: 'Ticket not found' });
      }

      const newComment = await ticket.addComment(userId, comment, isInternal);

      res.status(201).json({
        success: true,
        message: 'Comment added successfully',
        data: newComment
      });
    } catch (error) {
      console.error('Add comment error:', error);
      res.status(500).json({
        error: 'Failed to add comment',
        message: error.message
      });
    }
  }
);

// Get tickets by status
router.get('/status/:status',
  [
    param('status').isIn(['open', 'assigned', 'in-progress', 'resolved', 'closed']),
    query('includeOverdue').optional().isBoolean().toBoolean()
  ],
  handleValidationErrors,
  async (req, res) => {
    try {
      const { status } = req.params;
      const includeOverdue = req.query.includeOverdue || false;
      
      const tickets = await TicketLifecycleService.getTicketsByStatus(status, includeOverdue);

      res.json({
        success: true,
        data: tickets,
        count: tickets.length
      });
    } catch (error) {
      console.error('Get tickets by status error:', error);
      res.status(500).json({
        error: 'Failed to retrieve tickets',
        message: error.message
      });
    }
  }
);

// Get SLA statistics
router.get('/analytics/sla-stats',
  [query('dateRange').optional().isInt({ min: 1, max: 365 }).toInt()],
  handleValidationErrors,
  async (req, res) => {
    try {
      const dateRange = req.query.dateRange || 30;
      const stats = await TicketLifecycleService.getSLAStatistics(dateRange);

      res.json({
        success: true,
        data: stats,
        dateRange
      });
    } catch (error) {
      console.error('Get SLA stats error:', error);
      res.status(500).json({
        error: 'Failed to retrieve SLA statistics',
        message: error.message
      });
    }
  }
);

// Get ticket lifecycle history
router.get('/:id/history',
  [param('id').isUUID().withMessage('Valid ticket ID required')],
  handleValidationErrors,
  async (req, res) => {
    try {
      const history = await TicketLifecycleService.getLifecycleHistory(req.params.id);

      res.json({
        success: true,
        data: history
      });
    } catch (error) {
      console.error('Get ticket history error:', error);
      res.status(500).json({
        error: 'Failed to retrieve ticket history',
        message: error.message
      });
    }
  }
);

module.exports = router;