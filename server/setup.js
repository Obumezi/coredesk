const { Pool } = require('pg');
const fs = require('fs');
const path = require('path');

// Database connection
const pool = new Pool({
  host: process.env.DB_HOST || 'localhost',
  port: process.env.DB_PORT || 5432,
  database: process.env.DB_NAME || 'it_support_tool',
  user: process.env.DB_USER || 'postgres',
  password: process.env.DB_PASSWORD || 'postgres',
});

async function setupDatabase() {
  try {
    console.log('🔧 Setting up database...');
    
    // Read and execute the init SQL file
    const initSQL = fs.readFileSync(path.join(__dirname, '../database/init.sql'), 'utf8');
    
    await pool.query(initSQL);
    
    console.log('✅ Database setup completed successfully!');
    console.log('📝 Sample users created:');
    console.log('   Admin: admin@company.com / admin123');
    console.log('   Agent: john.agent@company.com / admin123');
    console.log('   User: jane.user@company.com / admin123');
    
  } catch (error) {
    console.error('❌ Database setup failed:', error.message);
    console.log('💡 Make sure PostgreSQL is running and accessible');
    console.log('💡 You can use Docker: docker-compose up -d');
  } finally {
    await pool.end();
  }
}

// Run setup if called directly
if (require.main === module) {
  setupDatabase();
}

module.exports = { setupDatabase };