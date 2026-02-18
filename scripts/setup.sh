#!/bin/bash

# VDDM Platform Setup Script
# This script sets up the development environment for the Vector Database Defense Matrix platform

set -e  # Exit on any error

echo "🚀 Setting up VDDM Platform..."
echo "================================="

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# Function to print colored output
print_status() {
    echo -e "${BLUE}[INFO]${NC} $1"
}

print_success() {
    echo -e "${GREEN}[SUCCESS]${NC} $1"
}

print_warning() {
    echo -e "${YELLOW}[WARNING]${NC} $1"
}

print_error() {
    echo -e "${RED}[ERROR]${NC} $1"
}

# Check if required tools are installed
check_requirements() {
    print_status "Checking requirements..."
    
    # Check Node.js
    if ! command -v node &> /dev/null; then
        print_error "Node.js is not installed. Please install Node.js 18+ from https://nodejs.org/"
        exit 1
    fi
    
    NODE_VERSION=$(node --version | cut -d'v' -f2 | cut -d'.' -f1)
    if [ "$NODE_VERSION" -lt 18 ]; then
        print_error "Node.js version 18+ is required. Current version: $(node --version)"
        exit 1
    fi
    
    # Check npm
    if ! command -v npm &> /dev/null; then
        print_error "npm is not installed. Please install npm."
        exit 1
    fi
    
    # Check Docker
    if ! command -v docker &> /dev/null; then
        print_warning "Docker is not installed. You'll need Docker to run the databases."
        print_warning "Install Docker from https://docs.docker.com/get-docker/"
    fi
    
    # Check Docker Compose
    if ! command -v docker-compose &> /dev/null; then
        print_warning "Docker Compose is not installed. You'll need it to run the full stack."
        print_warning "Install Docker Compose from https://docs.docker.com/compose/install/"
    fi
    
    print_success "Requirements check completed"
}

# Create environment file
setup_environment() {
    print_status "Setting up environment configuration..."
    
    if [ ! -f .env ]; then
        cat > .env << EOF
# Environment Configuration
NODE_ENV=development

# Server Configuration
PORT=3001
FRONTEND_URL=http://localhost:3000

# Database Configuration
DB_HOST=localhost
DB_PORT=5432
DB_NAME=vddm_dev
DB_NAME_TEST=vddm_test
DB_USER=postgres
DB_PASSWORD=password
DB_SSL=false

# Vector Database Configuration
CHROMA_URL=http://localhost:8000

# OpenAI Configuration (required for embeddings)
OPENAI_API_KEY=your_openai_api_key_here

# JWT Configuration
JWT_SECRET=vddm_super_secret_jwt_key_change_this_in_production_$(date +%s)
JWT_EXPIRES_IN=7d

# Rate Limiting Configuration
RATE_LIMIT_WINDOW_MS=900000
RATE_LIMIT_MAX_REQUESTS=100
QUERY_RATE_LIMIT_WINDOW_MS=60000
QUERY_RATE_LIMIT_MAX_REQUESTS=30

# Feature Flags
ENABLE_ANALYTICS=true
ENABLE_USER_REGISTRATION=true
ENABLE_EMAIL_VERIFICATION=false
EOF
        print_success "Created .env file"
    else
        print_warning ".env file already exists, skipping creation"
    fi
}

# Install dependencies
install_dependencies() {
    print_status "Installing dependencies..."
    
    # Install root dependencies
    print_status "Installing root dependencies..."
    npm install
    
    # Install backend dependencies
    print_status "Installing backend dependencies..."
    cd backend
    npm install
    cd ..
    
    # Install frontend dependencies
    print_status "Installing frontend dependencies..."
    cd frontend
    npm install
    cd ..
    
    print_success "Dependencies installed successfully"
}

# Setup database
setup_database() {
    print_status "Setting up databases..."
    
    # Check if Docker is running
    if ! docker info &> /dev/null; then
        print_warning "Docker is not running. Please start Docker to set up databases."
        print_warning "You can manually start the databases later with: docker-compose up -d postgres chromadb redis"
        return
    fi
    
    # Start databases
    print_status "Starting PostgreSQL, ChromaDB, and Redis..."
    docker-compose up -d postgres chromadb redis
    
    # Wait for databases to be ready
    print_status "Waiting for databases to be ready..."
    sleep 10
    
    # Run migrations
    print_status "Running database migrations..."
    cd backend
    npm run migrate || print_warning "Migration failed - you may need to run it manually later"
    cd ..
    
    print_success "Databases setup completed"
}

# Import sample data
import_sample_data() {
    print_status "Importing consciousness framework sample data..."
    
    # Check if OpenAI API key is set
    if grep -q "your_openai_api_key_here" .env; then
        print_warning "OpenAI API key not set. Skipping sample data import."
        print_warning "To import sample data later:"
        print_warning "1. Set OPENAI_API_KEY in .env file"
        print_warning "2. Run: node scripts/import-research-framework.js"
        return
    fi
    
    # Import sample research framework
    node scripts/import-research-framework.js || print_warning "Sample data import failed - you can run it manually later"
    
    print_success "Sample data imported successfully"
}

# Create startup script
create_startup_script() {
    print_status "Creating startup scripts..."
    
    cat > start-dev.sh << 'EOF'
#!/bin/bash
echo "🚀 Starting VDDM Platform Development Environment..."

# Start databases
echo "Starting databases..."
docker-compose up -d postgres chromadb redis

# Wait a moment for databases to start
sleep 5

# Start backend and frontend concurrently
echo "Starting backend and frontend..."
npm run dev
EOF
    
    chmod +x start-dev.sh
    
    cat > stop-dev.sh << 'EOF'
#!/bin/bash
echo "🛑 Stopping VDDM Platform Development Environment..."

# Stop Docker services
docker-compose down

echo "Development environment stopped."
EOF
    
    chmod +x stop-dev.sh
    
    print_success "Startup scripts created: start-dev.sh and stop-dev.sh"
}

# Main setup function
main() {
    echo "Vector Database Defense Matrix (VDDM) Platform Setup"
    echo "===================================================="
    echo ""
    
    check_requirements
    echo ""
    
    setup_environment
    echo ""
    
    install_dependencies
    echo ""
    
    setup_database
    echo ""
    
    import_sample_data
    echo ""
    
    create_startup_script
    echo ""
    
    print_success "🎉 VDDM Platform setup completed!"
    echo ""
    echo "Next steps:"
    echo "1. Set your OpenAI API key in .env file (required for embeddings)"
    echo "2. Start the development environment: ./start-dev.sh"
    echo "3. Open http://localhost:3000 in your browser"
    echo ""
    echo "Useful commands:"
    echo "- Start development: ./start-dev.sh"
    echo "- Stop development: ./stop-dev.sh"
    echo "- View logs: docker-compose logs -f"
    echo "- Import sample data: node scripts/import-research-framework.js"
    echo ""
    echo "Documentation: See README.md for detailed information"
}

# Run main function
main
