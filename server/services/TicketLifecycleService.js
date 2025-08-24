const { Ticket, User, SLAPolicy } = require('../models');
const db = require('../config/database');

class TicketLifecycleService {
  // Define valid status transitions
  static VALID_TRANSITIONS = {
    'open': ['assigned', 'in-progress', 'resolved', 'closed'],
    'assigned': ['in-progress', 'resolved', 'closed', 'open'],
    'in-progress': ['resolved', 'assigned', 'closed'],
    'resolved': ['closed', 'in-progress'],
    'closed': [] // Closed tickets cannot be transitioned (except by reopening)
  };

  // Define required fields for each status
  static REQUIRED_FIELDS = {
    'assigned': ['assigned_to'],
    'in-progress': ['assigned_to'],
    'resolved': ['assigned_to'],
    'closed': []
  };

  // Validate if a status transition is allowed
  static isValidTransition(currentStatus, newStatus) {
    if (!this.VALID_TRANSITIONS[currentStatus]) {
      return false;
    }
    return this.VALID_TRANSITIONS[currentStatus].includes(newStatus);
  }

  // Create a new ticket (always starts as 'open')
  static async createTicket(ticketData, requesterId) {
    const client = await db.getClient();
    
    try {
      await client.query('BEGIN');
      
      // Validate requester exists
      const requester = await User.findById(requesterId);
      if (!requester) {
        throw new Error('Requester not found');
      }

      // Create ticket with 'open' status
      const ticket = await Ticket.create({
        ...ticketData,
        requesterId,
        status: 'open'
      });

      // Log lifecycle event
      await this.logLifecycleEvent(ticket.id, requesterId, 'created', 'open', {
        message: 'Ticket created',
        priority: ticket.priority,
        category: ticketData.categoryId
      });

      await client.query('COMMIT');
      return ticket;
      
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  // Assign ticket to an agent
  static async assignTicket(ticketId, agentId, assignedBy) {
    const client = await db.getClient();
    
    try {
      await client.query('BEGIN');
      
      const ticket = await Ticket.findById(ticketId);
      if (!ticket) {
        throw new Error('Ticket not found');
      }

      // Validate transition
      if (!this.isValidTransition(ticket.status, 'assigned')) {
        throw new Error(`Cannot assign ticket from status: ${ticket.status}`);
      }

      // Validate agent exists and is an agent
      const agent = await User.findById(agentId);
      if (!agent || agent.role !== 'agent') {
        throw new Error('Invalid agent specified');
      }

      // Update ticket
      const updatedTicket = await ticket.update({
        assignedTo: agentId,
        status: 'assigned'
      }, assignedBy);

      // Log lifecycle event
      await this.logLifecycleEvent(ticketId, assignedBy, 'assigned', 'assigned', {
        message: `Ticket assigned to ${agent.name}`,
        assignedTo: agentId,
        assignedToName: agent.name
      });

      await client.query('COMMIT');
      return updatedTicket;
      
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  // Start work on ticket (move to in-progress)
  static async startWork(ticketId, agentId) {
    const client = await db.getClient();
    
    try {
      await client.query('BEGIN');
      
      const ticket = await Ticket.findById(ticketId);
      if (!ticket) {
        throw new Error('Ticket not found');
      }

      // Validate transition
      if (!this.isValidTransition(ticket.status, 'in-progress')) {
        throw new Error(`Cannot start work on ticket from status: ${ticket.status}`);
      }

      // Validate agent is assigned to ticket or is the one starting work
      if (ticket.assignedTo && ticket.assignedTo !== agentId) {
        throw new Error('Only the assigned agent can start work on this ticket');
      }

      // If not assigned, assign to the agent starting work
      const updateData = {
        status: 'in-progress'
      };

      if (!ticket.assignedTo) {
        updateData.assignedTo = agentId;
      }

      const updatedTicket = await ticket.update(updateData, agentId);

      // Log lifecycle event
      await this.logLifecycleEvent(ticketId, agentId, 'started_work', 'in-progress', {
        message: 'Work started on ticket'
      });

      await client.query('COMMIT');
      return updatedTicket;
      
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  // Resolve ticket
  static async resolveTicket(ticketId, agentId, resolutionComment = null) {
    const client = await db.getClient();
    
    try {
      await client.query('BEGIN');
      
      const ticket = await Ticket.findById(ticketId);
      if (!ticket) {
        throw new Error('Ticket not found');
      }

      // Validate transition
      if (!this.isValidTransition(ticket.status, 'resolved')) {
        throw new Error(`Cannot resolve ticket from status: ${ticket.status}`);
      }

      // Validate agent is assigned to ticket
      if (ticket.assignedTo !== agentId) {
        throw new Error('Only the assigned agent can resolve this ticket');
      }

      // Update ticket
      const updatedTicket = await ticket.update({
        status: 'resolved',
        resolvedAt: new Date()
      }, agentId);

      // Add resolution comment if provided
      if (resolutionComment) {
        await ticket.addComment(agentId, resolutionComment, false);
      }

      // Log lifecycle event
      await this.logLifecycleEvent(ticketId, agentId, 'resolved', 'resolved', {
        message: 'Ticket resolved',
        resolutionComment: resolutionComment || 'No resolution comment provided'
      });

      await client.query('COMMIT');
      return updatedTicket;
      
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  // Close ticket (can be done by agent or requester)
  static async closeTicket(ticketId, userId, closeComment = null) {
    const client = await db.getClient();
    
    try {
      await client.query('BEGIN');
      
      const ticket = await Ticket.findById(ticketId);
      if (!ticket) {
        throw new Error('Ticket not found');
      }

      // Validate transition
      if (!this.isValidTransition(ticket.status, 'closed')) {
        throw new Error(`Cannot close ticket from status: ${ticket.status}`);
      }

      // Validate user can close ticket (requester, assigned agent, or admin)
      const user = await User.findById(userId);
      if (!user) {
        throw new Error('User not found');
      }

      const canClose = user.role === 'admin' || 
                      ticket.requesterId === userId || 
                      ticket.assignedTo === userId;

      if (!canClose) {
        throw new Error('You do not have permission to close this ticket');
      }

      // Update ticket
      const updatedTicket = await ticket.update({
        status: 'closed',
        closedAt: new Date()
      }, userId);

      // Add close comment if provided
      if (closeComment) {
        await ticket.addComment(userId, closeComment, false);
      }

      // Log lifecycle event
      await this.logLifecycleEvent(ticketId, userId, 'closed', 'closed', {
        message: 'Ticket closed',
        closedBy: user.name,
        closeComment: closeComment || 'No close comment provided'
      });

      await client.query('COMMIT');
      return updatedTicket;
      
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  // Reopen ticket (from resolved or closed back to assigned/in-progress)
  static async reopenTicket(ticketId, userId, reopenComment = null) {
    const client = await db.getClient();
    
    try {
      await client.query('BEGIN');
      
      const ticket = await Ticket.findById(ticketId);
      if (!ticket) {
        throw new Error('Ticket not found');
      }

      // Only resolved or closed tickets can be reopened
      if (!['resolved', 'closed'].includes(ticket.status)) {
        throw new Error(`Cannot reopen ticket from status: ${ticket.status}`);
      }

      // Validate user can reopen ticket (requester, assigned agent, or admin)
      const user = await User.findById(userId);
      if (!user) {
        throw new Error('User not found');
      }

      const canReopen = user.role === 'admin' || 
                       ticket.requesterId === userId || 
                       ticket.assignedTo === userId;

      if (!canReopen) {
        throw new Error('You do not have permission to reopen this ticket');
      }

      // Determine new status based on assignment
      const newStatus = ticket.assignedTo ? 'assigned' : 'open';

      // Update ticket
      const updatedTicket = await ticket.update({
        status: newStatus,
        resolvedAt: null,
        closedAt: null
      }, userId);

      // Add reopen comment if provided
      if (reopenComment) {
        await ticket.addComment(userId, reopenComment, false);
      }

      // Log lifecycle event
      await this.logLifecycleEvent(ticketId, userId, 'reopened', newStatus, {
        message: 'Ticket reopened',
        reopenedBy: user.name,
        reopenComment: reopenComment || 'No reopen comment provided'
      });

      await client.query('COMMIT');
      return updatedTicket;
      
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  // Reassign ticket to different agent
  static async reassignTicket(ticketId, newAgentId, reassignedBy, reassignComment = null) {
    const client = await db.getClient();
    
    try {
      await client.query('BEGIN');
      
      const ticket = await Ticket.findById(ticketId);
      if (!ticket) {
        throw new Error('Ticket not found');
      }

      // Cannot reassign closed tickets
      if (ticket.status === 'closed') {
        throw new Error('Cannot reassign closed tickets');
      }

      // Validate new agent
      const newAgent = await User.findById(newAgentId);
      if (!newAgent || newAgent.role !== 'agent') {
        throw new Error('Invalid agent specified');
      }

      const oldAgentId = ticket.assignedTo;
      
      // Update ticket
      const updatedTicket = await ticket.update({
        assignedTo: newAgentId,
        status: 'assigned' // Reset to assigned when reassigning
      }, reassignedBy);

      // Add reassignment comment
      const comment = reassignComment || `Ticket reassigned to ${newAgent.name}`;
      await ticket.addComment(reassignedBy, comment, false);

      // Log lifecycle event
      await this.logLifecycleEvent(ticketId, reassignedBy, 'reassigned', 'assigned', {
        message: `Ticket reassigned to ${newAgent.name}`,
        oldAgentId,
        newAgentId,
        newAgentName: newAgent.name
      });

      await client.query('COMMIT');
      return updatedTicket;
      
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  // Get ticket lifecycle history
  static async getLifecycleHistory(ticketId) {
    const query = `
      SELECT 
        tal.*,
        u.name as user_name,
        u.role as user_role
      FROM ticket_audit_log tal
      JOIN users u ON tal.user_id = u.id
      WHERE tal.ticket_id = $1
      ORDER BY tal.created_at ASC
    `;
    
    const result = await db.query(query, [ticketId]);
    return result.rows;
  }

  // Log lifecycle event
  static async logLifecycleEvent(ticketId, userId, action, newStatus, metadata = {}) {
    const query = `
      INSERT INTO ticket_audit_log (ticket_id, user_id, action, field_name, new_value)
      VALUES ($1, $2, $3, 'status', $4)
      RETURNING *
    `;
    
    const metadataString = JSON.stringify(metadata);
    const result = await db.query(query, [ticketId, userId, action, `${newStatus}|${metadataString}`]);
    return result.rows[0];
  }

  // Get tickets by status with SLA information
  static async getTicketsByStatus(status, includeOverdue = false) {
    let query = `
      SELECT 
        t.*,
        c.name as category_name,
        c.color as category_color,
        r.name as requester_name,
        r.email as requester_email,
        a.name as assigned_name,
        s.name as sla_policy_name,
        s.resolution_time_hours,
        CASE 
          WHEN t.sla_due_date IS NULL THEN 'no-sla'
          WHEN t.resolved_at IS NOT NULL AND t.resolved_at <= t.sla_due_date THEN 'met'
          WHEN t.resolved_at IS NOT NULL AND t.resolved_at > t.sla_due_date THEN 'breached'
          WHEN NOW() > t.sla_due_date THEN 'breached'
          WHEN (t.sla_due_date - NOW()) <= INTERVAL '2 hours' THEN 'at-risk'
          ELSE 'on-track'
        END as sla_status
      FROM tickets t
      LEFT JOIN categories c ON t.category_id = c.id
      LEFT JOIN users r ON t.requester_id = r.id
      LEFT JOIN users a ON t.assigned_to = a.id
      LEFT JOIN sla_policies s ON t.sla_policy_id = s.id
      WHERE t.status = $1
    `;
    
    const params = [status];
    
    if (includeOverdue) {
      query += ` AND t.sla_due_date IS NOT NULL AND NOW() > t.sla_due_date`;
    }
    
    query += ` ORDER BY t.created_at DESC`;
    
    const result = await db.query(query, params);
    return result.rows;
  }

  // Get SLA breach statistics
  static async getSLAStatistics(dateRange = 30) {
    const query = `
      SELECT 
        COUNT(*) as total_tickets,
        COUNT(CASE WHEN sla_due_date IS NOT NULL THEN 1 END) as tickets_with_sla,
        COUNT(CASE 
          WHEN sla_due_date IS NOT NULL 
          AND resolved_at IS NOT NULL 
          AND resolved_at <= sla_due_date 
          THEN 1 
        END) as sla_met,
        COUNT(CASE 
          WHEN sla_due_date IS NOT NULL 
          AND ((resolved_at IS NOT NULL AND resolved_at > sla_due_date) 
               OR (resolved_at IS NULL AND NOW() > sla_due_date))
          THEN 1 
        END) as sla_breached,
        AVG(EXTRACT(EPOCH FROM (resolved_at - created_at))/3600) as avg_resolution_hours
      FROM tickets 
      WHERE created_at >= NOW() - INTERVAL '${dateRange} days'
    `;
    
    const result = await db.query(query);
    const stats = result.rows[0];
    
    return {
      totalTickets: parseInt(stats.total_tickets),
      ticketsWithSLA: parseInt(stats.tickets_with_sla),
      slaMet: parseInt(stats.sla_met),
      slaBreached: parseInt(stats.sla_breached),
      slaComplianceRate: stats.tickets_with_sla > 0 ? 
        (stats.sla_met / stats.tickets_with_sla * 100).toFixed(2) : 0,
      avgResolutionHours: stats.avg_resolution_hours ? 
        parseFloat(stats.avg_resolution_hours).toFixed(2) : null
    };
  }
}

module.exports = TicketLifecycleService;