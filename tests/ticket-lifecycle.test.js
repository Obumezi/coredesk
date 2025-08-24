const request = require('supertest');
const app = require('../server/index');
const { User, Category, Ticket } = require('../server/models');
const TicketLifecycleService = require('../server/services/TicketLifecycleService');

describe('Ticket Lifecycle', () => {
  let adminToken, agentToken, userToken;
  let adminUser, agentUser, endUser;
  let category;

  beforeAll(async () => {
    // Create test users
    adminUser = await User.create({
      name: 'Test Admin',
      email: 'admin@test.com',
      password: 'password123',
      role: 'admin',
      department: 'IT'
    });

    agentUser = await User.create({
      name: 'Test Agent',
      email: 'agent@test.com',
      password: 'password123',
      role: 'agent',
      department: 'IT'
    });

    endUser = await User.create({
      name: 'Test User',
      email: 'user@test.com',
      password: 'password123',
      role: 'end-user',
      department: 'Marketing'
    });

    // Create test category
    category = await Category.create({
      name: 'Test Category',
      description: 'Test category for lifecycle testing',
      color: '#FF0000'
    });

    // Get authentication tokens
    const adminLogin = await request(app)
      .post('/api/auth/login')
      .send({ email: 'admin@test.com', password: 'password123' });
    adminToken = adminLogin.body.data.token;

    const agentLogin = await request(app)
      .post('/api/auth/login')
      .send({ email: 'agent@test.com', password: 'password123' });
    agentToken = agentLogin.body.data.token;

    const userLogin = await request(app)
      .post('/api/auth/login')
      .send({ email: 'user@test.com', password: 'password123' });
    userToken = userLogin.body.data.token;
  });

  describe('Ticket Creation', () => {
    test('should create a new ticket with open status', async () => {
      const ticketData = {
        subject: 'Test ticket for lifecycle',
        description: 'This is a test ticket to verify the lifecycle functionality',
        categoryId: category.id,
        priority: 'medium',
        requesterId: endUser.id
      };

      const response = await request(app)
        .post('/api/tickets')
        .set('Authorization', `Bearer ${userToken}`)
        .send(ticketData);

      expect(response.status).toBe(201);
      expect(response.body.success).toBe(true);
      expect(response.body.data.status).toBe('open');
      expect(response.body.data.ticketNumber).toMatch(/^IT-\d{4}-\d{4}$/);
    });

    test('should validate required fields', async () => {
      const response = await request(app)
        .post('/api/tickets')
        .set('Authorization', `Bearer ${userToken}`)
        .send({
          subject: 'Too short',
          description: 'Short'
        });

      expect(response.status).toBe(400);
      expect(response.body.error).toBe('Validation failed');
    });
  });

  describe('Ticket Assignment', () => {
    let ticket;

    beforeEach(async () => {
      ticket = await TicketLifecycleService.createTicket({
        subject: 'Assignment test ticket',
        description: 'Testing ticket assignment functionality',
        categoryId: category.id,
        priority: 'high'
      }, endUser.id);
    });

    test('should assign ticket to agent', async () => {
      const response = await request(app)
        .post(`/api/tickets/${ticket.id}/assign`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          agentId: agentUser.id,
          assignedBy: adminUser.id
        });

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data.status).toBe('assigned');
      expect(response.body.data.assignedTo).toBe(agentUser.id);
    });

    test('should not allow invalid agent assignment', async () => {
      const response = await request(app)
        .post(`/api/tickets/${ticket.id}/assign`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          agentId: endUser.id, // End user, not agent
          assignedBy: adminUser.id
        });

      expect(response.status).toBe(400);
      expect(response.body.error).toBe('Failed to assign ticket');
    });
  });

  describe('Ticket Work Progress', () => {
    let assignedTicket;

    beforeEach(async () => {
      const ticket = await TicketLifecycleService.createTicket({
        subject: 'Work progress test ticket',
        description: 'Testing work progress functionality',
        categoryId: category.id,
        priority: 'medium'
      }, endUser.id);

      assignedTicket = await TicketLifecycleService.assignTicket(
        ticket.id,
        agentUser.id,
        adminUser.id
      );
    });

    test('should start work on assigned ticket', async () => {
      const response = await request(app)
        .post(`/api/tickets/${assignedTicket.id}/start-work`)
        .set('Authorization', `Bearer ${agentToken}`)
        .send({
          agentId: agentUser.id
        });

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data.status).toBe('in-progress');
    });

    test('should not allow non-assigned agent to start work', async () => {
      // Create another agent
      const otherAgent = await User.create({
        name: 'Other Agent',
        email: 'other@test.com',
        password: 'password123',
        role: 'agent',
        department: 'IT'
      });

      const response = await request(app)
        .post(`/api/tickets/${assignedTicket.id}/start-work`)
        .set('Authorization', `Bearer ${agentToken}`)
        .send({
          agentId: otherAgent.id
        });

      expect(response.status).toBe(400);
      expect(response.body.error).toBe('Failed to start work on ticket');
    });
  });

  describe('Ticket Resolution', () => {
    let inProgressTicket;

    beforeEach(async () => {
      const ticket = await TicketLifecycleService.createTicket({
        subject: 'Resolution test ticket',
        description: 'Testing ticket resolution functionality',
        categoryId: category.id,
        priority: 'low'
      }, endUser.id);

      const assignedTicket = await TicketLifecycleService.assignTicket(
        ticket.id,
        agentUser.id,
        adminUser.id
      );

      inProgressTicket = await TicketLifecycleService.startWork(
        assignedTicket.id,
        agentUser.id
      );
    });

    test('should resolve ticket with comment', async () => {
      const resolutionComment = 'Issue resolved by restarting the service';

      const response = await request(app)
        .post(`/api/tickets/${inProgressTicket.id}/resolve`)
        .set('Authorization', `Bearer ${agentToken}`)
        .send({
          agentId: agentUser.id,
          resolutionComment
        });

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data.status).toBe('resolved');
      expect(response.body.data.resolvedAt).toBeTruthy();
    });

    test('should resolve ticket without comment', async () => {
      const response = await request(app)
        .post(`/api/tickets/${inProgressTicket.id}/resolve`)
        .set('Authorization', `Bearer ${agentToken}`)
        .send({
          agentId: agentUser.id
        });

      expect(response.status).toBe(200);
      expect(response.body.data.status).toBe('resolved');
    });
  });

  describe('Ticket Closure', () => {
    let resolvedTicket;

    beforeEach(async () => {
      const ticket = await TicketLifecycleService.createTicket({
        subject: 'Closure test ticket',
        description: 'Testing ticket closure functionality',
        categoryId: category.id,
        priority: 'urgent'
      }, endUser.id);

      const assignedTicket = await TicketLifecycleService.assignTicket(
        ticket.id,
        agentUser.id,
        adminUser.id
      );

      const inProgressTicket = await TicketLifecycleService.startWork(
        assignedTicket.id,
        agentUser.id
      );

      resolvedTicket = await TicketLifecycleService.resolveTicket(
        inProgressTicket.id,
        agentUser.id,
        'Test resolution'
      );
    });

    test('should close resolved ticket', async () => {
      const response = await request(app)
        .post(`/api/tickets/${resolvedTicket.id}/close`)
        .set('Authorization', `Bearer ${userToken}`)
        .send({
          userId: endUser.id,
          closeComment: 'Issue confirmed resolved'
        });

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data.status).toBe('closed');
      expect(response.body.data.closedAt).toBeTruthy();
    });

    test('should allow agent to close ticket', async () => {
      const response = await request(app)
        .post(`/api/tickets/${resolvedTicket.id}/close`)
        .set('Authorization', `Bearer ${agentToken}`)
        .send({
          userId: agentUser.id
        });

      expect(response.status).toBe(200);
      expect(response.body.data.status).toBe('closed');
    });
  });

  describe('Ticket Reopening', () => {
    let closedTicket;

    beforeEach(async () => {
      // Create and close a ticket
      const ticket = await TicketLifecycleService.createTicket({
        subject: 'Reopen test ticket',
        description: 'Testing ticket reopening functionality',
        categoryId: category.id,
        priority: 'medium'
      }, endUser.id);

      const assignedTicket = await TicketLifecycleService.assignTicket(
        ticket.id,
        agentUser.id,
        adminUser.id
      );

      const resolvedTicket = await TicketLifecycleService.resolveTicket(
        assignedTicket.id,
        agentUser.id
      );

      closedTicket = await TicketLifecycleService.closeTicket(
        resolvedTicket.id,
        endUser.id
      );
    });

    test('should reopen closed ticket', async () => {
      const response = await request(app)
        .post(`/api/tickets/${closedTicket.id}/reopen`)
        .set('Authorization', `Bearer ${userToken}`)
        .send({
          userId: endUser.id,
          reopenComment: 'Issue has reoccurred'
        });

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data.status).toBe('assigned'); // Should go back to assigned since it has an agent
      expect(response.body.data.resolvedAt).toBeNull();
      expect(response.body.data.closedAt).toBeNull();
    });
  });

  describe('Ticket Comments', () => {
    let ticket;

    beforeEach(async () => {
      ticket = await TicketLifecycleService.createTicket({
        subject: 'Comment test ticket',
        description: 'Testing comment functionality',
        categoryId: category.id,
        priority: 'low'
      }, endUser.id);
    });

    test('should add public comment', async () => {
      const response = await request(app)
        .post(`/api/tickets/${ticket.id}/comments`)
        .set('Authorization', `Bearer ${userToken}`)
        .send({
          userId: endUser.id,
          comment: 'This is a public comment from the user',
          isInternal: false
        });

      expect(response.status).toBe(201);
      expect(response.body.success).toBe(true);
      expect(response.body.data.comment).toBe('This is a public comment from the user');
      expect(response.body.data.is_internal).toBe(false);
    });

    test('should add internal comment', async () => {
      const response = await request(app)
        .post(`/api/tickets/${ticket.id}/comments`)
        .set('Authorization', `Bearer ${agentToken}`)
        .send({
          userId: agentUser.id,
          comment: 'This is an internal note for agents',
          isInternal: true
        });

      expect(response.status).toBe(201);
      expect(response.body.data.is_internal).toBe(true);
    });
  });

  describe('Ticket History and Analytics', () => {
    test('should get ticket lifecycle history', async () => {
      // Create a ticket and go through full lifecycle
      const ticket = await TicketLifecycleService.createTicket({
        subject: 'History test ticket',
        description: 'Testing history functionality',
        categoryId: category.id,
        priority: 'high'
      }, endUser.id);

      await TicketLifecycleService.assignTicket(ticket.id, agentUser.id, adminUser.id);
      await TicketLifecycleService.startWork(ticket.id, agentUser.id);

      const response = await request(app)
        .get(`/api/tickets/${ticket.id}/history`)
        .set('Authorization', `Bearer ${agentToken}`);

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data.length).toBeGreaterThan(0);
      expect(response.body.data[0].action).toBe('created');
    });

    test('should get SLA statistics', async () => {
      const response = await request(app)
        .get('/api/tickets/analytics/sla-stats?dateRange=30')
        .set('Authorization', `Bearer ${adminToken}`);

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data).toHaveProperty('totalTickets');
      expect(response.body.data).toHaveProperty('slaComplianceRate');
    });
  });

  describe('Status Validation', () => {
    test('should validate status transitions', () => {
      expect(TicketLifecycleService.isValidTransition('open', 'assigned')).toBe(true);
      expect(TicketLifecycleService.isValidTransition('open', 'closed')).toBe(true);
      expect(TicketLifecycleService.isValidTransition('closed', 'in-progress')).toBe(false);
      expect(TicketLifecycleService.isValidTransition('resolved', 'assigned')).toBe(false);
    });

    test('should get tickets by status', async () => {
      const response = await request(app)
        .get('/api/tickets/status/open')
        .set('Authorization', `Bearer ${agentToken}`);

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(Array.isArray(response.body.data)).toBe(true);
    });
  });
});