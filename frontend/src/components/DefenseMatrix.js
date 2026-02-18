import React, { useState, useMemo } from 'react';
import styled from 'styled-components';
import { 
  Shield, 
  Search, 
  Filter, 
  Plus, 
  Eye, 
  Edit3, 
  Trash2,
  ChevronDown,
  ChevronRight,
  Target,
  BookOpen,
  Brain,
  BarChart3
} from 'lucide-react';
import { useQuery } from 'react-query';
import toast from 'react-hot-toast';

// API imports
import { getDefenses, deleteDefense } from '../services/api';

// Components
import LoadingSpinner from './LoadingSpinner';

const Container = styled.div`
  background: white;
  border-radius: 1rem;
  padding: 2rem;
  border: 1px solid ${props => props.theme.colors.border};
`;

const Header = styled.div`
  display: flex;
  justify-content: between;
  align-items: center;
  margin-bottom: 2rem;
  flex-wrap: wrap;
  gap: 1rem;
`;

const Title = styled.h2`
  font-size: 1.5rem;
  font-weight: 600;
  color: ${props => props.theme.colors.text};
  display: flex;
  align-items: center;
  gap: 0.5rem;
  flex: 1;
`;

const Controls = styled.div`
  display: flex;
  gap: 1rem;
  align-items: center;
  flex-wrap: wrap;
`;

const SearchInput = styled.input`
  padding: 0.75rem 1rem;
  border: 1px solid ${props => props.theme.colors.border};
  border-radius: 0.5rem;
  font-size: 0.9rem;
  min-width: 200px;
  
  &:focus {
    outline: none;
    border-color: ${props => props.theme.colors.primary};
    box-shadow: 0 0 0 3px ${props => props.theme.colors.primary}20;
  }
`;

const FilterSelect = styled.select`
  padding: 0.75rem 1rem;
  border: 1px solid ${props => props.theme.colors.border};
  border-radius: 0.5rem;
  font-size: 0.9rem;
  background: white;
  
  &:focus {
    outline: none;
    border-color: ${props => props.theme.colors.primary};
  }
`;

const AddButton = styled.button`
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.75rem 1.5rem;
  background: ${props => props.theme.colors.primary};
  color: white;
  border: none;
  border-radius: 0.5rem;
  font-weight: 500;
  cursor: pointer;
  transition: all 0.2s ease;
  
  &:hover {
    background: ${props => props.theme.colors.primaryHover};
  }
`;

const DefenseList = styled.div`
  display: flex;
  flex-direction: column;
  gap: 1rem;
`;

const DefenseCard = styled.div`
  border: 1px solid ${props => props.theme.colors.border};
  border-radius: 0.75rem;
  overflow: hidden;
  transition: all 0.2s ease;
  
  &:hover {
    border-color: ${props => props.theme.colors.primary};
    box-shadow: 0 4px 12px rgba(0, 0, 0, 0.1);
  }
`;

const DefenseHeader = styled.div`
  padding: 1.5rem;
  background: ${props => props.theme.colors.surface};
  cursor: pointer;
  display: flex;
  justify-content: space-between;
  align-items: center;
`;

const DefenseInfo = styled.div`
  flex: 1;
`;

const DefenseCategory = styled.div`
  display: inline-block;
  padding: 0.25rem 0.75rem;
  border-radius: 1rem;
  font-size: 0.8rem;
  font-weight: 500;
  margin-bottom: 0.5rem;
  background: ${props => {
    switch (props.category) {
      case 'philosophical': return '#8b5cf6';
      case 'methodological': return '#06b6d4';
      case 'empirical': return '#10b981';
      case 'logical': return '#f59e0b';
      default: return props.theme.colors.textSecondary;
    }
  }}20;
  color: ${props => {
    switch (props.category) {
      case 'philosophical': return '#8b5cf6';
      case 'methodological': return '#06b6d4';
      case 'empirical': return '#10b981';
      case 'logical': return '#f59e0b';
      default: return props.theme.colors.textSecondary;
    }
  }};
`;

const DefenseTitle = styled.h3`
  font-size: 1.1rem;
  font-weight: 600;
  color: ${props => props.theme.colors.text};
  margin-bottom: 0.5rem;
  line-height: 1.3;
`;

const DefenseMeta = styled.div`
  display: flex;
  gap: 1rem;
  color: ${props => props.theme.colors.textSecondary};
  font-size: 0.9rem;
`;

const ConfidenceBar = styled.div`
  width: 60px;
  height: 4px;
  background: ${props => props.theme.colors.border};
  border-radius: 2px;
  overflow: hidden;
  margin-top: 0.25rem;
`;

const ConfidenceFill = styled.div`
  height: 100%;
  background: ${props => {
    if (props.confidence >= 0.8) return props.theme.colors.success;
    if (props.confidence >= 0.6) return props.theme.colors.warning;
    return props.theme.colors.error;
  }};
  width: ${props => props.confidence * 100}%;
  transition: width 0.3s ease;
`;

const DefenseActions = styled.div`
  display: flex;
  gap: 0.5rem;
  align-items: center;
`;

const ActionButton = styled.button`
  padding: 0.5rem;
  border: 1px solid ${props => props.theme.colors.border};
  background: white;
  color: ${props => props.theme.colors.textSecondary};
  border-radius: 0.375rem;
  cursor: pointer;
  transition: all 0.2s ease;
  
  &:hover {
    background: ${props => props.theme.colors.surface};
    color: ${props => props.theme.colors.text};
  }
`;

const ExpandButton = styled.button`
  padding: 0.5rem;
  border: none;
  background: none;
  color: ${props => props.theme.colors.textSecondary};
  cursor: pointer;
  transition: all 0.2s ease;
  
  &:hover {
    color: ${props => props.theme.colors.text};
  }
`;

const DefenseContent = styled.div`
  padding: 1.5rem;
  border-top: 1px solid ${props => props.theme.colors.border};
  background: white;
`;

const ObjectionText = styled.div`
  margin-bottom: 1.5rem;
`;

const SectionLabel = styled.h4`
  font-size: 0.9rem;
  font-weight: 600;
  color: ${props => props.theme.colors.textSecondary};
  margin-bottom: 0.5rem;
  text-transform: uppercase;
  letter-spacing: 0.5px;
`;

const ContentText = styled.p`
  line-height: 1.6;
  color: ${props => props.theme.colors.text};
`;

const ResponseText = styled.div`
  background: ${props => props.theme.colors.surface};
  padding: 1rem;
  border-radius: 0.5rem;
  border-left: 4px solid ${props => props.theme.colors.primary};
`;

const EmptyState = styled.div`
  text-align: center;
  padding: 3rem;
  color: ${props => props.theme.colors.textSecondary};
`;

const EmptyIcon = styled.div`
  font-size: 3rem;
  margin-bottom: 1rem;
  opacity: 0.5;
`;

const DefenseMatrix = ({ paperId }) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [expandedDefenses, setExpandedDefenses] = useState(new Set());

  // Fetch defenses
  const { data: defenses, isLoading, error, refetch } = useQuery(
    ['defenses', paperId, categoryFilter],
    () => getDefenses({ 
      paper_id: paperId, 
      category: categoryFilter === 'all' ? undefined : categoryFilter 
    }),
    { enabled: !!paperId }
  );

  // Filter defenses based on search term
  const filteredDefenses = useMemo(() => {
    if (!defenses?.defenses) return [];
    
    return defenses.defenses.filter(defense => {
      const matchesSearch = !searchTerm || 
        defense.objection_text.toLowerCase().includes(searchTerm.toLowerCase()) ||
        defense.response_text.toLowerCase().includes(searchTerm.toLowerCase());
      
      return matchesSearch;
    });
  }, [defenses, searchTerm]);

  const toggleExpanded = (defenseId) => {
    const newExpanded = new Set(expandedDefenses);
    if (newExpanded.has(defenseId)) {
      newExpanded.delete(defenseId);
    } else {
      newExpanded.add(defenseId);
    }
    setExpandedDefenses(newExpanded);
  };

  const handleDelete = async (defenseId) => {
    if (!window.confirm('Are you sure you want to delete this defense entry?')) {
      return;
    }

    try {
      await deleteDefense(defenseId);
      toast.success('Defense entry deleted');
      refetch();
    } catch (error) {
      toast.error('Failed to delete defense entry');
    }
  };

  const handleAddDefense = () => {
    // TODO: Open modal or navigate to add defense form
    toast.info('Add defense functionality coming soon');
  };

  if (isLoading) {
    return (
      <Container>
        <LoadingSpinner />
      </Container>
    );
  }

  if (error) {
    return (
      <Container>
        <div>Error loading defense matrix: {error.message}</div>
      </Container>
    );
  }

  return (
    <Container>
      <Header>
        <Title>
          <Shield size={20} />
          Defense Matrix
        </Title>
        
        <Controls>
          <SearchInput
            type="text"
            placeholder="Search defenses..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
          
          <FilterSelect
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
          >
            <option value="all">All Categories</option>
            <option value="philosophical">Philosophical</option>
            <option value="methodological">Methodological</option>
            <option value="empirical">Empirical</option>
            <option value="logical">Logical</option>
          </FilterSelect>
          
          <AddButton onClick={handleAddDefense}>
            <Plus size={16} />
            Add Defense
          </AddButton>
        </Controls>
      </Header>

      {filteredDefenses.length === 0 ? (
        <EmptyState>
          <EmptyIcon>
            <Shield size={48} />
          </EmptyIcon>
          <h3>No Defense Entries</h3>
          <p>
            {searchTerm || categoryFilter !== 'all' 
              ? 'No defenses match your current filters.'
              : 'Start building your defense matrix by adding your first defense entry.'
            }
          </p>
        </EmptyState>
      ) : (
        <DefenseList>
          {filteredDefenses.map((defense) => (
            <DefenseCard key={defense.id}>
              <DefenseHeader onClick={() => toggleExpanded(defense.id)}>
                <DefenseInfo>
                  <DefenseCategory category={defense.objection_category}>
                    {defense.objection_category}
                  </DefenseCategory>
                  <DefenseTitle>
                    {defense.objection_text.substring(0, 100)}
                    {defense.objection_text.length > 100 ? '...' : ''}
                  </DefenseTitle>
                  <DefenseMeta>
                    <span>Confidence: {(defense.confidence_level * 100).toFixed(0)}%</span>
                    <ConfidenceBar>
                      <ConfidenceFill confidence={defense.confidence_level} />
                    </ConfidenceBar>
                  </DefenseMeta>
                </DefenseInfo>
                
                <DefenseActions onClick={(e) => e.stopPropagation()}>
                  <ActionButton onClick={() => toast.info('Edit functionality coming soon')}>
                    <Edit3 size={14} />
                  </ActionButton>
                  <ActionButton onClick={() => handleDelete(defense.id)}>
                    <Trash2 size={14} />
                  </ActionButton>
                  <ExpandButton>
                    {expandedDefenses.has(defense.id) ? 
                      <ChevronDown size={16} /> : 
                      <ChevronRight size={16} />
                    }
                  </ExpandButton>
                </DefenseActions>
              </DefenseHeader>
              
              {expandedDefenses.has(defense.id) && (
                <DefenseContent>
                  <ObjectionText>
                    <SectionLabel>Objection</SectionLabel>
                    <ContentText>{defense.objection_text}</ContentText>
                  </ObjectionText>
                  
                  <div>
                    <SectionLabel>Defense Response</SectionLabel>
                    <ResponseText>
                      <ContentText>{defense.response_text}</ContentText>
                    </ResponseText>
                  </div>
                  
                  {defense.supporting_evidence && defense.supporting_evidence.length > 0 && (
                    <div style={{ marginTop: '1rem' }}>
                      <SectionLabel>Supporting Evidence</SectionLabel>
                      {JSON.parse(defense.supporting_evidence).map((evidence, index) => (
                        <div key={index} style={{ marginBottom: '0.5rem' }}>
                          <ContentText>
                            <strong>{evidence.type}:</strong> {evidence.citation}
                          </ContentText>
                        </div>
                      ))}
                    </div>
                  )}
                </DefenseContent>
              )}
            </DefenseCard>
          ))}
        </DefenseList>
      )}
    </Container>
  );
};

export default DefenseMatrix;
