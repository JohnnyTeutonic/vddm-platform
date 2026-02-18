import React, { useState, useMemo } from 'react';
import styled from 'styled-components';
import {
  AlertTriangle,
  AlertCircle,
  Info,
  Shield,
  Filter,
  Search,
  ChevronDown,
  ChevronRight
} from 'lucide-react';

const Container = styled.div``;

const Header = styled.div`
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: ${props => props.theme.spacing.xl};
  flex-wrap: wrap;
  gap: ${props => props.theme.spacing.md};
`;

const Title = styled.h2`
  font-size: 1.5rem;
  font-weight: 600;
  color: ${props => props.theme.colors.text};
`;

const Stats = styled.div`
  display: flex;
  gap: ${props => props.theme.spacing.lg};
`;

const Stat = styled.div`
  text-align: center;
`;

const StatValue = styled.div`
  font-size: 1.5rem;
  font-weight: 700;
  color: ${props => props.theme.colors.primary};
`;

const StatLabel = styled.div`
  font-size: 0.8rem;
  color: ${props => props.theme.colors.textSecondary};
  text-transform: uppercase;
  letter-spacing: 0.5px;
`;

const Controls = styled.div`
  display: flex;
  gap: ${props => props.theme.spacing.md};
  margin-bottom: ${props => props.theme.spacing.lg};
  flex-wrap: wrap;
`;

const SearchInput = styled.input`
  flex: 1;
  min-width: 250px;
  padding: ${props => props.theme.spacing.md};
  border: 2px solid ${props => props.theme.colors.border};
  border-radius: 0.5rem;
  font-size: 0.9rem;

  &:focus {
    outline: none;
    border-color: ${props => props.theme.colors.primary};
  }
`;

const FilterSelect = styled.select`
  padding: ${props => props.theme.spacing.md};
  border: 2px solid ${props => props.theme.colors.border};
  border-radius: 0.5rem;
  font-size: 0.9rem;
  background: white;

  &:focus {
    outline: none;
    border-color: ${props => props.theme.colors.primary};
  }
`;

const ObjectionList = styled.div`
  display: flex;
  flex-direction: column;
  gap: ${props => props.theme.spacing.md};
`;

const ObjectionCard = styled.div`
  background: white;
  border: 2px solid ${props => props.theme.colors.border};
  border-radius: 0.75rem;
  overflow: hidden;
  transition: all 0.2s ease;

  &:hover {
    border-color: ${props => props.theme.colors.primary};
    box-shadow: 0 4px 12px rgba(0, 0, 0, 0.1);
  }
`;

const ObjectionHeader = styled.div`
  padding: ${props => props.theme.spacing.lg};
  background: ${props => props.theme.colors.surface};
  cursor: pointer;
  display: flex;
  align-items: flex-start;
  gap: ${props => props.theme.spacing.md};
`;

const SeverityIcon = styled.div`
  width: 2.5rem;
  height: 2.5rem;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  background: ${props => {
    if (props.severity === 'high') return props.theme.colors.error + '20';
    if (props.severity === 'medium') return props.theme.colors.warning + '20';
    return props.theme.colors.success + '20';
  }};
  color: ${props => {
    if (props.severity === 'high') return props.theme.colors.error;
    if (props.severity === 'medium') return props.theme.colors.warning;
    return props.theme.colors.success;
  }};
`;

const ObjectionInfo = styled.div`
  flex: 1;
`;

const ObjectionTitle = styled.div`
  font-weight: 600;
  font-size: 1rem;
  color: ${props => props.theme.colors.text};
  margin-bottom: ${props => props.theme.spacing.sm};
`;

const ObjectionMeta = styled.div`
  display: flex;
  gap: ${props => props.theme.spacing.lg};
  font-size: 0.85rem;
  color: ${props => props.theme.colors.textSecondary};
`;

const CategoryBadge = styled.span`
  padding: 0.25rem 0.75rem;
  border-radius: 1rem;
  font-size: 0.75rem;
  font-weight: 600;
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

const ExpandIcon = styled.div`
  color: ${props => props.theme.colors.textSecondary};
`;

const ObjectionContent = styled.div`
  padding: ${props => props.theme.spacing.lg};
  border-top: 1px solid ${props => props.theme.colors.border};
`;

const ObjectionText = styled.p`
  color: ${props => props.theme.colors.text};
  line-height: 1.6;
  margin-bottom: ${props => props.theme.spacing.lg};
`;

const Actions = styled.div`
  display: flex;
  gap: ${props => props.theme.spacing.md};
`;

const Button = styled.button`
  padding: ${props => props.theme.spacing.sm} ${props => props.theme.spacing.lg};
  background: ${props => props.primary ? props.theme.colors.primary : props.theme.colors.surface};
  color: ${props => props.primary ? 'white' : props.theme.colors.text};
  border: ${props => props.primary ? 'none' : `2px solid ${props.theme.colors.border}`};
  border-radius: 0.5rem;
  font-weight: 600;
  font-size: 0.9rem;
  cursor: pointer;
  transition: all 0.2s ease;
  display: flex;
  align-items: center;
  gap: ${props => props.theme.spacing.sm};

  &:hover {
    background: ${props => props.primary ? props.theme.colors.primaryHover : props.theme.colors.primary};
    color: white;
  }
`;

const EmptyState = styled.div`
  text-align: center;
  padding: ${props => props.theme.spacing.xxl};
  color: ${props => props.theme.colors.textSecondary};
`;

function CritiqueList({ paperId, critiques, onCreateDefense }) {
  const [searchTerm, setSearchTerm] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [severityFilter, setSeverityFilter] = useState('all');
  const [expandedObjections, setExpandedObjections] = useState(new Set());

  // Extract all objections from critiques
  const allObjections = useMemo(() => {
    if (!critiques || critiques.length === 0) return [];
    
    const objections = [];
    critiques.forEach(critique => {
      if (critique.individualCritiques) {
        Object.entries(critique.individualCritiques).forEach(([criticId, criticData]) => {
          // Parse critique to extract objections
          // This is a simplified version - you'd need more sophisticated parsing
          objections.push({
            id: `${critique.id}_${criticId}`,
            critiqueId: critique.id,
            criticName: criticData.criticName,
            category: criticData.focus || 'general',
            severity: 'high', // Would need to parse from critique text
            text: criticData.critique || '',
            timestamp: critique.timestamp
          });
        });
      }
    });
    
    return objections;
  }, [critiques]);

  // Filter objections
  const filteredObjections = useMemo(() => {
    return allObjections.filter(objection => {
      const matchesSearch = !searchTerm || 
        objection.text.toLowerCase().includes(searchTerm.toLowerCase()) ||
        objection.criticName.toLowerCase().includes(searchTerm.toLowerCase());
      
      const matchesCategory = categoryFilter === 'all' || objection.category === categoryFilter;
      const matchesSeverity = severityFilter === 'all' || objection.severity === severityFilter;
      
      return matchesSearch && matchesCategory && matchesSeverity;
    });
  }, [allObjections, searchTerm, categoryFilter, severityFilter]);

  // Calculate stats
  const stats = useMemo(() => {
    return {
      total: allObjections.length,
      high: allObjections.filter(o => o.severity === 'high').length,
      medium: allObjections.filter(o => o.severity === 'medium').length,
      low: allObjections.filter(o => o.severity === 'low').length
    };
  }, [allObjections]);

  const toggleExpanded = (objectionId) => {
    const newExpanded = new Set(expandedObjections);
    if (newExpanded.has(objectionId)) {
      newExpanded.delete(objectionId);
    } else {
      newExpanded.add(objectionId);
    }
    setExpandedObjections(newExpanded);
  };

  const getSeverityIcon = (severity) => {
    if (severity === 'high') return AlertTriangle;
    if (severity === 'medium') return AlertCircle;
    return Info;
  };

  if (!critiques || critiques.length === 0) {
    return (
      <EmptyState>
        <h3>No critiques generated yet</h3>
        <p>Run adversarial analysis to identify potential objections</p>
      </EmptyState>
    );
  }

  return (
    <Container>
      <Header>
        <Title>Review Objections & Critiques</Title>
        <Stats>
          <Stat>
            <StatValue>{stats.total}</StatValue>
            <StatLabel>Total</StatLabel>
          </Stat>
          <Stat>
            <StatValue style={{ color: '#ef4444' }}>{stats.high}</StatValue>
            <StatLabel>High</StatLabel>
          </Stat>
          <Stat>
            <StatValue style={{ color: '#f59e0b' }}>{stats.medium}</StatValue>
            <StatLabel>Medium</StatLabel>
          </Stat>
          <Stat>
            <StatValue style={{ color: '#10b981' }}>{stats.low}</StatValue>
            <StatLabel>Low</StatLabel>
          </Stat>
        </Stats>
      </Header>

      <Controls>
        <SearchInput
          type="text"
          placeholder="Search objections..."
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
        <FilterSelect
          value={severityFilter}
          onChange={(e) => setSeverityFilter(e.target.value)}
        >
          <option value="all">All Severities</option>
          <option value="high">High</option>
          <option value="medium">Medium</option>
          <option value="low">Low</option>
        </FilterSelect>
      </Controls>

      <ObjectionList>
        {filteredObjections.map(objection => {
          const SeverityIconComponent = getSeverityIcon(objection.severity);
          const isExpanded = expandedObjections.has(objection.id);
          
          return (
            <ObjectionCard key={objection.id}>
              <ObjectionHeader onClick={() => toggleExpanded(objection.id)}>
                <SeverityIcon severity={objection.severity}>
                  <SeverityIconComponent size={20} />
                </SeverityIcon>
                <ObjectionInfo>
                  <ObjectionTitle>
                    {objection.criticName} - {objection.severity.toUpperCase()} Priority
                  </ObjectionTitle>
                  <ObjectionMeta>
                    <CategoryBadge category={objection.category}>
                      {objection.category}
                    </CategoryBadge>
                    <span>{new Date(objection.timestamp).toLocaleDateString()}</span>
                  </ObjectionMeta>
                </ObjectionInfo>
                <ExpandIcon>
                  {isExpanded ? <ChevronDown size={20} /> : <ChevronRight size={20} />}
                </ExpandIcon>
              </ObjectionHeader>
              
              {isExpanded && (
                <ObjectionContent>
                  <ObjectionText>{objection.text}</ObjectionText>
                  <Actions>
                    <Button 
                      primary 
                      onClick={() => onCreateDefense(objection)}
                    >
                      <Shield size={16} />
                      Create Defense
                    </Button>
                    <Button>Dismiss</Button>
                  </Actions>
                </ObjectionContent>
              )}
            </ObjectionCard>
          );
        })}
      </ObjectionList>

      {filteredObjections.length === 0 && (
        <EmptyState>
          <h3>No objections match your filters</h3>
          <p>Try adjusting your search or filter criteria</p>
        </EmptyState>
      )}
    </Container>
  );
}

export default CritiqueList;

