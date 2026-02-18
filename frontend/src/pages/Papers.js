import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from 'react-query';
import styled from 'styled-components';
import {
  FileText,
  Shield,
  Calendar,
  User,
  Plus,
  Search,
  Filter,
  ChevronRight
} from 'lucide-react';
import { getPapers } from '../services/api';
import LoadingSpinner from '../components/LoadingSpinner';

const Container = styled.div`
  max-width: 1200px;
  margin: 0 auto;
  padding: ${props => props.theme.spacing.xl};
`;

const Header = styled.div`
  margin-bottom: ${props => props.theme.spacing.xl};
`;

const Title = styled.h1`
  font-size: 2rem;
  font-weight: 700;
  color: ${props => props.theme.colors.text};
  margin-bottom: ${props => props.theme.spacing.sm};
`;

const Subtitle = styled.p`
  color: ${props => props.theme.colors.textSecondary};
  font-size: 1.1rem;
`;

const Controls = styled.div`
  display: flex;
  gap: ${props => props.theme.spacing.md};
  margin-bottom: ${props => props.theme.spacing.xl};
  flex-wrap: wrap;
`;

const SearchBox = styled.div`
  flex: 1;
  min-width: 250px;
  position: relative;
`;

const SearchInput = styled.input`
  width: 100%;
  padding: ${props => props.theme.spacing.md} ${props => props.theme.spacing.md} ${props => props.theme.spacing.md} 3rem;
  border: 2px solid ${props => props.theme.colors.border};
  border-radius: 0.5rem;
  font-size: 1rem;
  transition: all 0.2s ease;

  &:focus {
    outline: none;
    border-color: ${props => props.theme.colors.primary};
    box-shadow: 0 0 0 3px ${props => props.theme.colors.primary}20;
  }
`;

const SearchIcon = styled.div`
  position: absolute;
  left: 1rem;
  top: 50%;
  transform: translateY(-50%);
  color: ${props => props.theme.colors.textSecondary};
`;

const Button = styled.button`
  padding: ${props => props.theme.spacing.md} ${props => props.theme.spacing.lg};
  background: ${props => props.primary ? props.theme.colors.primary : props.theme.colors.surface};
  color: ${props => props.primary ? 'white' : props.theme.colors.text};
  border: ${props => props.primary ? 'none' : `2px solid ${props.theme.colors.border}`};
  border-radius: 0.5rem;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.2s ease;
  display: flex;
  align-items: center;
  gap: ${props => props.theme.spacing.sm};

  &:hover {
    background: ${props => props.primary ? props.theme.colors.primaryHover : props.theme.colors.primary};
    color: white;
    transform: translateY(-1px);
  }
`;

const PaperGrid = styled.div`
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(350px, 1fr));
  gap: ${props => props.theme.spacing.lg};
`;

const PaperCard = styled(Link)`
  background: white;
  border: 2px solid ${props => props.theme.colors.border};
  border-radius: 0.75rem;
  padding: ${props => props.theme.spacing.xl};
  text-decoration: none;
  transition: all 0.2s ease;
  display: flex;
  flex-direction: column;
  gap: ${props => props.theme.spacing.md};

  &:hover {
    border-color: ${props => props.theme.colors.primary};
    box-shadow: 0 4px 12px rgba(0, 0, 0, 0.1);
    transform: translateY(-2px);
  }
`;

const PaperTitle = styled.h3`
  font-size: 1.1rem;
  font-weight: 600;
  color: ${props => props.theme.colors.text};
  line-height: 1.4;
`;

const PaperMeta = styled.div`
  display: flex;
  gap: ${props => props.theme.spacing.lg};
  color: ${props => props.theme.colors.textSecondary};
  font-size: 0.85rem;
  flex-wrap: wrap;
`;

const MetaItem = styled.div`
  display: flex;
  align-items: center;
  gap: 0.375rem;
`;

const PaperStats = styled.div`
  display: flex;
  gap: ${props => props.theme.spacing.lg};
  padding-top: ${props => props.theme.spacing.md};
  border-top: 1px solid ${props => props.theme.colors.border};
`;

const Stat = styled.div`
  display: flex;
  align-items: center;
  gap: 0.375rem;
  color: ${props => props.theme.colors.textSecondary};
  font-size: 0.85rem;
`;

const StatValue = styled.span`
  font-weight: 600;
  color: ${props => props.theme.colors.primary};
`;

const ViewLink = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  color: ${props => props.theme.colors.primary};
  font-weight: 600;
  font-size: 0.9rem;
  margin-top: auto;
  padding-top: ${props => props.theme.spacing.md};
`;

const EmptyState = styled.div`
  text-align: center;
  padding: ${props => props.theme.spacing.xxl};
  color: ${props => props.theme.colors.textSecondary};
`;

const LoadingContainer = styled.div`
  display: flex;
  justify-content: center;
  padding: ${props => props.theme.spacing.xxl};
`;

function Papers() {
  const [searchTerm, setSearchTerm] = useState('');
  
  const { data, isLoading, isError } = useQuery('papers', getPapers);

  const filteredPapers = data?.papers?.filter(paper => 
    searchTerm === '' || 
    paper.title?.toLowerCase().includes(searchTerm.toLowerCase()) ||
    paper.authors?.some(author => author.toLowerCase().includes(searchTerm.toLowerCase()))
  ) || [];

  if (isLoading) {
    return (
      <Container>
        <LoadingContainer>
          <LoadingSpinner size="large" text="Loading papers..." />
        </LoadingContainer>
      </Container>
    );
  }

  if (isError) {
    return (
      <Container>
        <EmptyState>
          <h3>Failed to load papers</h3>
          <p>Please try again later</p>
        </EmptyState>
      </Container>
    );
  }

  return (
    <Container>
      <Header>
        <Title>Research Papers</Title>
        <Subtitle>
          Browse papers with comprehensive defence matrices
        </Subtitle>
      </Header>

      <Controls>
        <SearchBox>
          <SearchIcon>
            <Search size={18} />
          </SearchIcon>
          <SearchInput
            type="text"
            placeholder="Search papers by title or author..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
        </SearchBox>
        <Button>
          <Filter size={18} />
          Filter
        </Button>
        <Button primary>
          <Plus size={18} />
          New Paper
        </Button>
      </Controls>

      {filteredPapers.length === 0 ? (
        <EmptyState>
          <FileText size={48} style={{ opacity: 0.3, marginBottom: '1rem' }} />
          <h3>No papers found</h3>
          <p>
            {searchTerm ? 'Try adjusting your search terms' : 'Create your first paper to get started'}
          </p>
        </EmptyState>
      ) : (
        <PaperGrid>
          {filteredPapers.map(paper => (
            <PaperCard key={paper.id} to={`/papers/${paper.id}`}>
              <PaperTitle>{paper.title || 'Untitled Paper'}</PaperTitle>
              
              <PaperMeta>
                {paper.authors && paper.authors.length > 0 && (
                  <MetaItem>
                    <User size={14} />
                    {paper.authors[0]}
                    {paper.authors.length > 1 && ` +${paper.authors.length - 1}`}
                  </MetaItem>
                )}
                {paper.created_at && (
                  <MetaItem>
                    <Calendar size={14} />
                    {new Date(paper.created_at).toLocaleDateString()}
                  </MetaItem>
                )}
              </PaperMeta>

              <PaperStats>
                <Stat>
                  <Shield size={14} />
                  <StatValue>{paper.total_defenses || 0}</StatValue> defences
                </Stat>
              </PaperStats>

              <ViewLink>
                View Details
                <ChevronRight size={16} />
              </ViewLink>
            </PaperCard>
          ))}
        </PaperGrid>
      )}
    </Container>
  );
}

export default Papers;

