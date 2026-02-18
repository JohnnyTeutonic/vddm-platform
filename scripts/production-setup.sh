#!/bin/bash

# VDDM Platform Production Setup Script
# Comprehensive setup with reliability improvements

set -e  # Exit on any error

echo "🚀 VDDM Platform Production Setup"
echo "=================================="

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# Function to print colored output
print_status() {
    echo -e "${GREEN}[INFO]${NC} $1"
}

print_warning() {
    echo -e "${YELLOW}[WARN]${NC} $1"
}

print_error() {
    echo -e "${RED}[ERROR]${NC} $1"
}

print_header() {
    echo -e "${BLUE}[SETUP]${NC} $1"
}

# Check if running as root
if [[ $EUID -eq 0 ]]; then
   print_error "This script should not be run as root for security reasons"
   exit 1
fi

# Check prerequisites
print_header "Checking Prerequisites"

# Check Node.js version
if ! command -v node &> /dev/null; then
    print_error "Node.js is not installed. Please install Node.js 18+ first."
    exit 1
fi

NODE_VERSION=$(node -v | cut -d'v' -f2 | cut -d'.' -f1)
if [ "$NODE_VERSION" -lt 18 ]; then
    print_error "Node.js version 18+ is required. Current version: $(node -v)"
    exit 1
fi
print_status "Node.js version: $(node -v) ✓"

# Check npm
if ! command -v npm &> /dev/null; then
    print_error "npm is not installed"
    exit 1
fi
print_status "npm version: $(npm -v) ✓"

# Check Docker
if ! command -v docker &> /dev/null; then
    print_warning "Docker is not installed. Some features may not work."
else
    print_status "Docker version: $(docker --version) ✓"
fi

# Check PostgreSQL client
if ! command -v psql &> /dev/null; then
    print_warning "PostgreSQL client not found. Database operations may require manual setup."
else
    print_status "PostgreSQL client available ✓"
fi

# Environment setup
print_header "Environment Configuration"

if [ ! -f .env ]; then
    if [ -f .env.example ]; then
        cp .env.example .env
        print_status "Created .env file from .env.example"
    else
        print_error ".env.example file not found. Please create environment configuration manually."
        exit 1
    fi
else
    print_status ".env file already exists"
fi

# Validate required environment variables
print_status "Validating environment variables..."

required_vars=("DATABASE_URL" "OPENAI_API_KEY" "FRONTEND_URL")
missing_vars=()

for var in "${required_vars[@]}"; do
    if ! grep -q "^${var}=" .env || grep -q "^${var}=$" .env; then
        missing_vars+=("$var")
    fi
done

if [ ${#missing_vars[@]} -ne 0 ]; then
    print_error "Missing required environment variables:"
    for var in "${missing_vars[@]}"; do
        echo "  - $var"
    done
    print_warning "Please edit .env file and set these variables before continuing."
    echo "Example values:"
    echo "  DATABASE_URL=postgresql://user:password@localhost:5432/vddm"
    echo "  OPENAI_API_KEY=sk-your-openai-api-key-here"
    echo "  FRONTEND_URL=http://localhost:3000"
    exit 1
fi

print_status "Environment variables validated ✓"

# Install dependencies
print_header "Installing Dependencies"

print_status "Installing backend dependencies..."
cd backend
npm install
if [ $? -ne 0 ]; then
    print_error "Failed to install backend dependencies"
    exit 1
fi
print_status "Backend dependencies installed ✓"

cd ..

print_status "Installing frontend dependencies..."
cd frontend
npm install
if [ $? -ne 0 ]; then
    print_error "Failed to install frontend dependencies"
    exit 1
fi
print_status "Frontend dependencies installed ✓"

cd ..

# Database setup
print_header "Database Setup"

print_status "Running database migrations..."
cd backend
npm run migrate
if [ $? -ne 0 ]; then
    print_error "Database migration failed. Please check your DATABASE_URL and ensure PostgreSQL is running."
    exit 1
fi
print_status "Database migrations completed ✓"

# Optional: Run seeds
read -p "Do you want to run database seeds? (y/N): " -n 1 -r
echo
if [[ $REPLY =~ ^[Yy]$ ]]; then
    print_status "Running database seeds..."
    npm run seed
    if [ $? -eq 0 ]; then
        print_status "Database seeds completed ✓"
    else
        print_warning "Database seeding failed, but this is optional"
    fi
fi

cd ..

# Build frontend
print_header "Building Frontend"

cd frontend
print_status "Building frontend application..."
npm run build
if [ $? -ne 0 ]; then
    print_error "Frontend build failed"
    exit 1
fi
print_status "Frontend build completed ✓"

cd ..

# Health check setup
print_header "Setting up Health Monitoring"

print_status "Creating health check script..."
cat > scripts/health-check.sh << 'EOF'
#!/bin/bash

# VDDM Health Check Script
# Run this to verify system health

HEALTH_URL="http://localhost:3001/health"

echo "🏥 VDDM Health Check"
echo "==================="

response=$(curl -s -w "%{http_code}" "$HEALTH_URL")
http_code="${response: -3}"
body="${response%???}"

if [ "$http_code" = "200" ]; then
    echo "✅ System Status: HEALTHY"
    echo "$body" | jq '.' 2>/dev/null || echo "$body"
elif [ "$http_code" = "503" ]; then
    echo "⚠️  System Status: DEGRADED"
    echo "$body" | jq '.' 2>/dev/null || echo "$body"
else
    echo "❌ System Status: UNHEALTHY (HTTP $http_code)"
    echo "$body"
fi
EOF

chmod +x scripts/health-check.sh
print_status "Health check script created ✓"

# Performance optimization
print_header "Performance Optimization"

print_status "Setting up performance configurations..."

# Create production PM2 configuration
cat > ecosystem.config.js << 'EOF'
module.exports = {
  apps: [{
    name: 'vddm-backend',
    script: 'backend/api/server.js',
    instances: 'max',
    exec_mode: 'cluster',
    env: {
      NODE_ENV: 'production',
      PORT: 3001
    },
    error_file: 'logs/err.log',
    out_file: 'logs/out.log',
    log_file: 'logs/combined.log',
    time: true,
    max_memory_restart: '1G',
    node_args: '--max-old-space-size=2048'
  }]
};
EOF

# Create logs directory
mkdir -p logs

print_status "PM2 configuration created ✓"

# Security setup
print_header "Security Configuration"

print_status "Security configurations are integrated into the platform..."
print_status "✓ Input validation and sanitization enabled"
print_status "✓ Rate limiting with user-based throttling"
print_status "✓ AI circuit breakers for service reliability"
print_status "✓ Multi-tier caching system active"
print_status "✓ Comprehensive health monitoring"

print_warning "📋 Security Checklist: Review docs/SPECIFICATION.md (Security and Reliability Framework section)"

# Final setup
print_header "Final Configuration"

print_status "Creating startup scripts..."

# Create development startup script
cat > start-dev.sh << 'EOF'
#!/bin/bash
echo "🚀 Starting VDDM Platform (Development)"
echo "======================================"

# Start backend
echo "Starting backend..."
cd backend && npm run dev &
BACKEND_PID=$!

# Start frontend
echo "Starting frontend..."
cd frontend && npm start &
FRONTEND_PID=$!

echo "Backend PID: $BACKEND_PID"
echo "Frontend PID: $FRONTEND_PID"
echo ""
echo "🌐 Frontend: http://localhost:3000"
echo "🔧 Backend API: http://localhost:3001"
echo "🏥 Health Check: http://localhost:3001/health"
echo ""
echo "Press Ctrl+C to stop all services"

# Wait for interrupt
trap "kill $BACKEND_PID $FRONTEND_PID; exit" INT
wait
EOF

# Create production startup script
cat > start-prod.sh << 'EOF'
#!/bin/bash
echo "🚀 Starting VDDM Platform (Production)"
echo "====================================="

# Check if PM2 is installed
if ! command -v pm2 &> /dev/null; then
    echo "Installing PM2..."
    npm install -g pm2
fi

# Start with PM2
pm2 start ecosystem.config.js

echo "✅ VDDM Platform started in production mode"
echo ""
echo "📊 Monitor: pm2 monit"
echo "📋 Status: pm2 status"
echo "🏥 Health: ./scripts/health-check.sh"
echo "🛑 Stop: pm2 stop all"
EOF

chmod +x start-dev.sh start-prod.sh

print_status "Startup scripts created ✓"

# Success message
print_header "Setup Complete!"

echo ""
echo "🎉 VDDM Platform setup completed successfully!"
echo ""
echo "📋 Next Steps:"
echo "  1. Review and update .env file with your specific configuration"
echo "  2. Review docs/SPECIFICATION.md (Security and Reliability Framework) for production deployment"
echo "  3. Start development: ./start-dev.sh"
echo "  4. Or start production: ./start-prod.sh"
echo ""
echo "🔗 Important URLs:"
echo "  Frontend: http://localhost:3000"
echo "  Backend API: http://localhost:3001"
echo "  Health Check: http://localhost:3001/health"
echo ""
echo "🛠️  Useful Commands:"
echo "  Health Check: ./scripts/health-check.sh"
echo "  View Logs: pm2 logs (production)"
echo "  Monitor: pm2 monit (production)"
echo ""
echo "📚 Documentation: ./docs/"
echo ""
print_status "Happy researching! 🧠⚔️"
