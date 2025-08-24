const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
require('dotenv').config();

const app = express();
const PORT = process.env.PORT || 5000;

// Middleware
app.use(helmet());
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Mock data for development
const mockUsers = [
  {
    id: '1',
    name: 'System Administrator',
    email: 'admin@company.com',
    password_hash: '$2a$10$id337SUL9qfQytG8Ew5mPOHCvzSDpPsR9BKyOCG0KTUZeSOc5g53m', // admin123
    role: 'admin',
    department: 'IT',
    is_active: true
  },
  {
    id: '2',
    name: 'John Agent',
    email: 'john.agent@company.com',
    password_hash: '$2a$10$id337SUL9qfQytG8Ew5mPOHCvzSDpPsR9BKyOCG0KTUZeSOc5g53m', // admin123
    role: 'agent',
    department: 'IT',
    is_active: true
  },
  {
    id: '3',
    name: 'Jane User',
    email: 'jane.user@company.com',
    password_hash: '$2a$10$id337SUL9qfQytG8Ew5mPOHCvzSDpPsR9BKyOCG0KTUZeSOc5g53m', // admin123
    role: 'end-user',
    department: 'Marketing',
    is_active: true
  }
];

const mockCategories = [
  { id: '1', name: 'Hardware', description: 'Computer hardware issues', color: '#FF6B6B' },
  { id: '2', name: 'Software', description: 'Software and application issues', color: '#4ECDC4' },
  { id: '3', name: 'Network', description: 'Network and connectivity issues', color: '#45B7D1' },
  { id: '4', name: 'Access', description: 'Account and access issues', color: '#96CEB4' }
];

let mockTickets = [];

// Generate JWT token
const generateToken = (user) => {
  return jwt.sign(
    { 
      userId: user.id, 
      email: user.email, 
      role: user.role 
    },
    process.env.JWT_SECRET || 'dev-secret-key',
    { expiresIn: '24h' }
  );
};

// Basic health check
app.get('/api/health', (req, res) => {
  res.json({ 
    status: 'OK', 
    message: 'IT Support Tool API is running (Development Mode)',
    timestamp: new Date().toISOString()
  });
});

// Auth routes
app.post('/api/auth/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    
    const user = mockUsers.find(u => u.email === email && u.is_active);
    if (!user) {
      return res.status(401).json({
        error: 'Authentication failed',
        message: 'Invalid email or password'
      });
    }

    const isValidPassword = await bcrypt.compare(password, user.password_hash);
    if (!isValidPassword) {
      return res.status(401).json({
        error: 'Authentication failed',
        message: 'Invalid email or password'
      });
    }

    const token = generateToken(user);
    const { password_hash, ...userWithoutPassword } = user;

    res.json({
      success: true,
      message: 'Login successful',
      data: {
        token,
        user: userWithoutPassword
      }
    });
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({
      error: 'Login failed',
      message: 'An error occurred during login'
    });
  }
});

// Verify token
app.get('/api/auth/verify', (req, res) => {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];

  if (!token) {
    return res.status(401).json({
      error: 'No token provided',
      message: 'Authorization token required'
    });
  }

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET || 'dev-secret-key');
    const user = mockUsers.find(u => u.id === decoded.userId && u.is_active);

    if (!user) {
      return res.status(401).json({
        error: 'Invalid token',
        message: 'User not found or inactive'
      });
    }

    const { password_hash, ...userWithoutPassword } = user;
    res.json({
      success: true,
      data: {
        user: userWithoutPassword,
        tokenValid: true
      }
    });
  } catch (error) {
    res.status(401).json({
      error: 'Invalid token',
      message: 'Token verification failed'
    });
  }
});

// Categories
app.get('/api/categories', (req, res) => {
  res.json({
    success: true,
    data: mockCategories
  });
});

// Users
app.get('/api/users', (req, res) => {
  const { role } = req.query;
  let users = mockUsers.filter(u => u.is_active);
  
  if (role) {
    users = users.filter(u => u.role === role);
  }
  
  const usersWithoutPasswords = users.map(({ password_hash, ...user }) => user);
  
  res.json({
    success: true,
    data: usersWithoutPasswords
  });
});

// Tickets
app.get('/api/tickets', (req, res) => {
  res.json({
    success: true,
    data: mockTickets
  });
});

app.post('/api/tickets', (req, res) => {
  const newTicket = {
    id: Date.now().toString(),
    ticketNumber: `IT-2024-${String(mockTickets.length + 1).padStart(4, '0')}`,
    ...req.body,
    status: 'open',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  };
  
  mockTickets.push(newTicket);
  
  res.status(201).json({
    success: true,
    message: 'Ticket created successfully',
    data: newTicket
  });
});

// Error handling middleware
app.use((err, req, res, next) => {
  console.error(err.stack);
  res.status(500).json({ 
    error: 'Something went wrong!',
    message: process.env.NODE_ENV === 'development' ? err.message : 'Internal server error'
  });
});

// 404 handler
app.use('*', (req, res) => {
  res.status(404).json({ error: 'Route not found' });
});

app.listen(PORT, () => {
  console.log(`🚀 IT Support Tool server running on port ${PORT} (Development Mode)`);
  console.log(`📊 Health check: http://localhost:${PORT}/api/health`);
  console.log(`💡 Using mock data - no database required`);
  console.log(`🔑 Demo credentials:`);
  console.log(`   Admin: admin@company.com / admin123`);
  console.log(`   Agent: john.agent@company.com / admin123`);
  console.log(`   User: jane.user@company.com / admin123`);
});

module.exports = app;