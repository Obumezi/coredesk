# IT Support Tool

A productivity-driven IT support platform powered by **Kiro** that helps organizations manage, track, and resolve support tickets efficiently while leveraging automation and AI assistance.

## Features

- 🎫 **Ticket Management** - Create, assign, update, and close tickets with categorization and prioritization
- 🤖 **Kiro Automation** - Auto-triage, assignment, and AI-powered resolution suggestions
- 📚 **Knowledge Base** - Searchable articles linked to ticket categories
- 📡 **Multi-Channel Support** - Email, web form, chat, Slack/Teams integration
- 📊 **Reporting & Analytics** - SLA tracking, trends, and performance dashboards
- 🚨 **Escalation & Notifications** - Automated escalation and real-time alerts

## Tech Stack

- **Frontend:** React
- **Backend:** Node.js/Express
- **Database:** PostgreSQL
- **AI Integration:** Kiro
- **Integrations:** Active Directory, Office 365, Slack/Teams

## Quick Start

1. **Install dependencies:**
   ```bash
   npm run install:all
   ```

2. **Set up environment:**
   ```bash
   cp .env.example .env
   # Edit .env with your configuration
   ```

3. **Start development servers:**
   ```bash
   npm run dev
   ```

4. **Access the application:**
   - API: http://localhost:5000
   - Frontend: http://localhost:3000
   - Health Check: http://localhost:5000/api/health

## Project Structure

```
it-support-tool/
├── server/                 # Backend API
│   ├── index.js           # Main server file
│   ├── models/            # Database models
│   ├── routes/            # API routes
│   ├── middleware/        # Custom middleware
│   └── utils/             # Utility functions
├── client/                # React frontend
├── database/              # Database migrations and seeds
└── docs/                  # Documentation
```

## Development

- `npm run dev` - Start both frontend and backend in development mode
- `npm run server:dev` - Start only the backend server
- `npm run client:dev` - Start only the frontend
- `npm test` - Run tests
- `npm run build` - Build for production

## Contributing

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Add tests if applicable
5. Submit a pull request

## License

MIT License