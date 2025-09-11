# Adaptive Quiz Application

## Overview

This is an adaptive quiz application built with React and Express that provides personalized learning experiences through intelligent question selection and performance analytics. The system fetches questions from Google Sheets, tracks user performance, and uses OpenAI to generate adaptive content based on learning patterns.

## User Preferences

Preferred communication style: Simple, everyday language.

## System Architecture

### Frontend Architecture
- **React with TypeScript**: Modern React application using functional components and hooks
- **Vite**: Fast development server and build tool for optimal performance
- **TanStack Query**: Server state management for efficient API caching and synchronization
- **Wouter**: Lightweight client-side routing solution
- **Tailwind CSS + shadcn/ui**: Utility-first styling with pre-built component library
- **Component Structure**: Modular design with separate sections for Quiz, Analytics, and Progress tracking

### Backend Architecture
- **Express.js**: REST API server handling quiz sessions, question management, and analytics
- **TypeScript**: Type-safe server-side development with shared schema validation
- **Drizzle ORM**: Type-safe database interactions with PostgreSQL
- **Modular Storage Layer**: Abstract storage interface supporting both in-memory and database implementations
- **Service Layer**: Separate services for Google Sheets integration and OpenAI interactions

### Data Storage Solutions
- **PostgreSQL**: Primary database using Neon serverless hosting
- **Drizzle Schema**: Structured tables for questions, quiz sessions, user answers, and performance analytics
- **Session Management**: Connect-pg-simple for PostgreSQL-based session storage
- **Memory Fallback**: In-memory storage implementation for development and testing

### Authentication and Authorization
- **Express Sessions**: Cookie-based session management
- **No Authentication System**: Current implementation focuses on functionality without user accounts
- **Session Persistence**: PostgreSQL-backed session storage for production environments

### External Dependencies

#### Third-Party Services
- **Google Sheets API**: Primary source for quiz questions with structured data import
- **OpenAI API (GPT-5)**: Adaptive question generation based on performance analysis
- **Neon Database**: Serverless PostgreSQL hosting for production data persistence

#### Key Integrations
- **Google Sheets Service**: Fetches and parses question data with fallback mechanisms
- **OpenAI Service**: Generates personalized questions targeting weak performance areas
- **Chart.js**: Data visualization for performance analytics and progress tracking

#### Development Tools
- **Replit Integration**: Development environment support with error overlays
- **Vite Plugins**: Hot reload, runtime error handling, and development tooling
- **Drizzle Kit**: Database schema migrations and management

The system is designed with adaptability in mind, allowing questions to be dynamically selected based on user performance patterns while maintaining robust fallback mechanisms for external service dependencies.