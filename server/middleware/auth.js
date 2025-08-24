const jwt = require('jsonwebtoken');
const { User } = require('../models');

// Middleware to verify JWT token
const authenticateToken = async (req, res, next) => {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1]; // Bearer TOKEN

  if (!token) {
    return res.status(401).json({ 
      error: 'Access denied', 
      message: 'No token provided' 
    });
  }

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    
    // Get user from database to ensure they still exist and are active
    const user = await User.findById(decoded.userId);
    if (!user || !user.isActive) {
      return res.status(401).json({ 
        error: 'Access denied', 
        message: 'Invalid or inactive user' 
      });
    }

    req.user = user;
    next();
  } catch (error) {
    console.error('Token verification error:', error);
    return res.status(403).json({ 
      error: 'Access denied', 
      message: 'Invalid token' 
    });
  }
};

// Middleware to check if user has required role
const requireRole = (roles) => {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ 
        error: 'Access denied', 
        message: 'Authentication required' 
      });
    }

    const userRoles = Array.isArray(roles) ? roles : [roles];
    
    if (!userRoles.includes(req.user.role)) {
      return res.status(403).json({ 
        error: 'Access denied', 
        message: `Required role: ${userRoles.join(' or ')}` 
      });
    }

    next();
  };
};

// Middleware to check if user can access ticket
const canAccessTicket = async (req, res, next) => {
  try {
    const ticketId = req.params.id;
    const user = req.user;

    if (!ticketId) {
      return res.status(400).json({ 
        error: 'Bad request', 
        message: 'Ticket ID required' 
      });
    }

    // Admin can access all tickets
    if (user.role === 'admin') {
      return next();
    }

    // Get ticket to check permissions
    const { Ticket } = require('../models');
    const ticket = await Ticket.findById(ticketId);
    
    if (!ticket) {
      return res.status(404).json({ 
        error: 'Not found', 
        message: 'Ticket not found' 
      });
    }

    // Check if user can access this ticket
    const canAccess = user.role === 'agent' || // Agents can access all tickets
                     ticket.requesterId === user.id || // Requester can access their tickets
                     ticket.assignedTo === user.id; // Assigned agent can access

    if (!canAccess) {
      return res.status(403).json({ 
        error: 'Access denied', 
        message: 'You do not have permission to access this ticket' 
      });
    }

    req.ticket = ticket;
    next();
  } catch (error) {
    console.error('Ticket access check error:', error);
    res.status(500).json({ 
      error: 'Server error', 
      message: 'Failed to verify ticket access' 
    });
  }
};

// Middleware to check if user can modify ticket
const canModifyTicket = async (req, res, next) => {
  try {
    const user = req.user;
    const ticket = req.ticket; // Should be set by canAccessTicket middleware

    if (!ticket) {
      return res.status(400).json({ 
        error: 'Bad request', 
        message: 'Ticket not found in request context' 
      });
    }

    // Admin can modify all tickets
    if (user.role === 'admin') {
      return next();
    }

    // Agents can modify tickets they're assigned to or unassigned tickets
    if (user.role === 'agent') {
      return next();
    }

    // End users can only add comments to their own tickets
    if (user.role === 'end-user' && ticket.requesterId === user.id) {
      // Only allow comment operations for end users
      if (req.route.path.includes('/comments')) {
        return next();
      }
    }

    return res.status(403).json({ 
      error: 'Access denied', 
      message: 'You do not have permission to modify this ticket' 
    });
  } catch (error) {
    console.error('Ticket modify check error:', error);
    res.status(500).json({ 
      error: 'Server error', 
      message: 'Failed to verify ticket modification rights' 
    });
  }
};

module.exports = {
  authenticateToken,
  requireRole,
  canAccessTicket,
  canModifyTicket
};