import React, { useState, useEffect, useCallback } from 'react';
import styled from 'styled-components';
import { 
  Search as SearchIcon, 
  Filter, 
  Clock, 
  Star, 
  Zap, 
  Brain,
  MessageSquare,
  TrendingUp,
  Layers,
  BookOpen
} from 'lucide-react';
import { useQuery, useMutation } from 'react-query';
import toast from 'react-hot-toast';
import debounce from 'lodash.debounce';

// API service
import { searchDefenses } from '../services/api';

// Components
import LoadingSpinner from '../components/LoadingSpinner';
import SearchResult from '../components/SearchResult';
import SearchFilters from '../components/SearchFilters';

const SearchContainer = styled.div`
  max-width: 1400px;
  margin: 0 auto;
  padding: 0 ${props => props.theme.spacing.lg};
`;

const SearchHeader = styled.div`
  text-align: center;
  margin-bottom: ${props => props.theme.spacing.xxl};
`;

const Title = styled.h1`
  font-size: 3rem;
  font-weight: 700;
  color: ${props => props.theme.colors.text};
  margin-bottom: ${props => props.theme.spacing.md};
  background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
  -webkit-background-clip: text;
  -webkit-text-fill-color: transparent;
  background-clip: text;
`;

const Subtitle = styled.p`
  font-size: 1.25rem;
  color: ${props => props.theme.colors.textSecondary};
  max-width: 700px;
  margin: 0 auto ${props => props.theme.spacing.lg};
`;

const SearchModeToggle = styled.div`
  display: flex;
  justify-content: center;
  gap: ${props => props.theme.spacing.sm};
  margin-bottom: ${props => props.theme.spacing.xl};
`;

const ModeButton = styled.button`
  padding: ${props => props.theme.spacing.sm} ${props => props.theme.spacing.lg};
  border: 2px solid ${props => props.active ? props.theme.colors.primary : props.theme.colors.border};
  background: ${props => props.active ? props.theme.colors.primary : 'transparent'};
  color: ${props => props.active ? 'white' : props.theme.colors.text};
  border-radius: 2rem;
  font-weight: 600;
  display: flex;
  align-items: center;
  gap: ${props => props.theme.spacing.xs};
  transition: all 0.2s ease;
  cursor: pointer;

  &:hover {
    border-color: ${props => props.theme.colors.primary};
    background: ${props => props.active ? props.theme.colors.primaryHover : props.theme.colors.primaryLight};
  }
`;

const SearchForm = styled.form`
  display: flex;
  gap: ${props => props.theme.spacing.md};
  margin-bottom: ${props => props.theme.spacing.xl};
  
  @media (max-width: ${props => props.theme.breakpoints.mobile}) {
    flex-direction: column;
  }
`;

const SearchInputContainer = styled.div`
  position: relative;
  flex: 1;
`;

const SearchInput = styled.input`
  width: 100%;
  padding: ${props => props.theme.spacing.lg} ${props => props.theme.spacing.lg} ${props => props.theme.spacing.lg} 3.5rem;
  border: 2px solid ${props => props.theme.colors.border};
  border-radius: 1rem;
  font-size: 1.125rem;
  transition: all 0.2s ease;
  box-shadow: 0 4px 6px rgba(0, 0, 0, 0.05);

  &:focus {
    border-color: ${props => props.theme.colors.primary};
    box-shadow: 0 0 0 3px ${props => props.theme.colors.primaryLight};
  }

  &::placeholder {
    color: ${props => props.theme.colors.textSecondary};
  }
`;

const SearchIconContainer = styled.div`
  position: absolute;
  left: ${props => props.theme.spacing.lg};
  top: 50%;
  transform: translateY(-50%);
  color: ${props => props.theme.colors.textSecondary};
`;

const SearchButton = styled.button`
  padding: ${props => props.theme.spacing.lg} ${props => props.theme.spacing.xl};
  background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
  color: white;
  border-radius: 1rem;
  font-weight: 600;
  font-size: 1.125rem;
  transition: all 0.2s ease;
  box-shadow: 0 4px 6px rgba(0, 0, 0, 0.1);
  min-width: 120px;

  &:hover:not(:disabled) {
    transform: translateY(-2px);
    box-shadow: 0 6px 12px rgba(0, 0, 0, 0.15);
  }

  &:disabled {
    opacity: 0.6;
    cursor: not-allowed;
    transform: none;
  }
`;

const FilterButton = styled.button`
  padding: ${props => props.theme.spacing.lg};
  background-color: ${props => props.theme.colors.surface};
  border: 2px solid ${props => props.theme.colors.border};
  border-radius: 1rem;
  display: flex;
  align-items: center;
  gap: ${props => props.theme.spacing.sm};
  transition: all 0.2s ease;

  &:hover {
    border-color: ${props => props.theme.colors.borderHover};
  }

  &.active {
    border-color: ${props => props.theme.colors.primary};
    background-color: ${props => props.theme.colors.primary};
    color: white;
  }
`;

const QuickSuggestions = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: ${props => props.theme.spacing.sm};
  margin-bottom: ${props => props.theme.spacing.xl};
  justify-content: center;
`;

const SuggestionChip = styled.button`
  padding: ${props => props.theme.spacing.sm} ${props => props.theme.spacing.md};
  background: ${props => props.theme.colors.surface};
  border: 1px solid ${props => props.theme.colors.border};
  border-radius: 1.5rem;
  font-size: 0.875rem;
  color: ${props => props.theme.colors.text};
  transition: all 0.2s ease;

  &:hover {
    background: ${props => props.theme.colors.primary};
    color: white;
    border-color: ${props => props.theme.colors.primary};
    transform: translateY(-1px);
  }
`;

const ResultsContainer = styled.div`
  display: grid;
  grid-template-columns: ${props => props.showFilters ? '320px 1fr' : '1fr'};
  gap: ${props => props.theme.spacing.xl};
  
  @media (max-width: ${props => props.theme.breakpoints.tablet}) {
    grid-template-columns: 1fr;
  }
`;

const ResultsSection = styled.div``;

const ResultsHeader = styled.div`
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: ${props => props.theme.spacing.lg};
  padding: ${props => props.theme.spacing.lg};
  background: ${props => props.theme.colors.surface};
  border-radius: 1rem;
  border: 1px solid ${props => props.theme.colors.border};
`;

const ResultsStats = styled.div`
  display: flex;
  gap: ${props => props.theme.spacing.lg};
  align-items: center;
`;

const StatItem = styled.div`
  display: flex;
  align-items: center;
  gap: ${props => props.theme.spacing.xs};
  color: ${props => props.theme.colors.textSecondary};
  font-size: 0.875rem;
`;

const ResultsList = styled.div`
  display: flex;
  flex-direction: column;
  gap: ${props => props.theme.spacing.lg};
`;

const EmptyState = styled.div`
  text-align: center;
  padding: ${props => props.theme.spacing.xxl};
  color: ${props => props.theme.colors.textSecondary};
  background: ${props => props.theme.colors.surface};
  border-radius: 1rem;
  border: 1px solid ${props => props.theme.colors.border};
`;

const LoadingContainer = styled.div`
  text-align: center;
  padding: ${props => props.theme.spacing.xxl};
  background: ${props => props.theme.colors.surface};
  border-radius: 1rem;
  border: 1px solid ${props => props.theme.colors.border};
`;

const QueryAnalysisCard = styled.div`
  background: ${props => props.theme.colors.surface};
  border: 1px solid ${props => props.theme.colors.border};
  border-radius: 1rem;
  padding: ${props => props.theme.spacing.lg};
  margin-bottom: ${props => props.theme.spacing.lg};
`;

const ResultExplanationCard = styled.div`
  background: linear-gradient(135deg, #667eea20 0%, #764ba220 100%);
  border: 1px solid ${props => props.theme.colors.primary}40;
  border-radius: 1rem;
  padding: ${props => props.theme.spacing.lg};
  margin-bottom: ${props => props.theme.spacing.lg};
`;

function Search() {
  const [query, setQuery] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [searchMode, setSearchMode] = useState('enhanced'); // 'enhanced' or 'standard'
  const [showFilters, setShowFilters] = useState(false);
  const [filters, setFilters] = useState({
    category: '',
    threshold: 0.7,
    limit: 10,
    includeChunks: true,
    includeCitations: false,
    explainResults: true,
    useAI: true
  });

  // Quick suggestions
  const quickSuggestions = [
    'hard problem of consciousness',
    'Chinese room argument',
    'substrate independence',
    'qualia objections',
    'functionalism criticism',
    'zombie argument',
    'explanatory gap',
    'integrated information theory'
  ];

  // Debounced search for real-time suggestions
  const debouncedSearch = useCallback(
    debounce(async (searchTerm) => {
      if (searchTerm.length > 2) {
        // Could implement real-time suggestions here
      }
    }, 300),
    []
  );

  useEffect(() => {
    debouncedSearch(query);
  }, [query, debouncedSearch]);

  // Search query
  const {
    data: searchResults,
    isLoading,
    error,
    refetch
  } = useQuery(
    ['search', searchQuery, searchMode, filters],
    () => {
      const searchOptions = { 
        ...filters, 
        useAI: searchMode === 'enhanced',
        rerank: searchMode === 'enhanced'
      };
      return searchDefenses(searchQuery, searchOptions);
    },
    {
      enabled: !!searchQuery,
      onError: (error) => {
        toast.error('Search failed. Please try again.');
        console.error('Search error:', error);
      }
    }
  );

  const handleSearch = (e) => {
    e.preventDefault();
    if (query.trim()) {
      setSearchQuery(query.trim());
    }
  };

  const handleSuggestionClick = (suggestion) => {
    setQuery(suggestion);
    setSearchQuery(suggestion);
  };

  const handleFilterChange = (newFilters) => {
    setFilters(prev => ({ ...prev, ...newFilters }));
  };

  const handleModeChange = (mode) => {
    setSearchMode(mode);
    setFilters(prev => ({ ...prev, useAI: mode === 'enhanced' }));
    if (searchQuery) {
      // Trigger new search with different mode
      setTimeout(() => refetch(), 100);
    }
  };

  return (
    <SearchContainer>
      <SearchHeader>
        <Title>AI-Enhanced Defense Matrix Search</Title>
        <Subtitle>
          Intelligent semantic search with AI-powered query processing, 
          real-time collaboration, and comprehensive result analysis.
        </Subtitle>
        
        <SearchModeToggle>
          <ModeButton 
            active={searchMode === 'enhanced'} 
            onClick={() => handleModeChange('enhanced')}
          >
            <Brain size={18} />
            AI Enhanced
          </ModeButton>
          <ModeButton 
            active={searchMode === 'standard'} 
            onClick={() => handleModeChange('standard')}
          >
            <Zap size={18} />
            Standard
          </ModeButton>
        </SearchModeToggle>
      </SearchHeader>

      <SearchForm onSubmit={handleSearch}>
        <SearchInputContainer>
          <SearchIconContainer>
            <SearchIcon size={24} />
          </SearchIconContainer>
          <SearchInput
            type="text"
            placeholder="Ask about consciousness, objections, or philosophical arguments..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </SearchInputContainer>
        
        <FilterButton
          type="button"
          className={showFilters ? 'active' : ''}
          onClick={() => setShowFilters(!showFilters)}
        >
          <Filter size={20} />
          Filters
        </FilterButton>
        
        <SearchButton type="submit" disabled={isLoading || !query.trim()}>
          {isLoading ? <LoadingSpinner size={20} /> : 'Search'}
        </SearchButton>
      </SearchForm>

      {!searchQuery && (
        <QuickSuggestions>
          {quickSuggestions.map((suggestion, index) => (
            <SuggestionChip
              key={index}
              onClick={() => handleSuggestionClick(suggestion)}
            >
              {suggestion}
            </SuggestionChip>
          ))}
        </QuickSuggestions>
      )}

      <ResultsContainer showFilters={showFilters}>
        {showFilters && (
          <SearchFilters
            filters={filters}
            onChange={handleFilterChange}
            searchMode={searchMode}
          />
        )}

        <ResultsSection>
          {searchResults && (
            <>
              <ResultsHeader>
                <ResultsStats>
                  <StatItem>
                    <BookOpen size={16} />
                    {searchResults.total_results} result{searchResults.total_results !== 1 ? 's' : ''}
                  </StatItem>
                  <StatItem>
                    <Clock size={16} />
                    {searchResults.response_time_ms}ms
                  </StatItem>
                  {searchResults.ai_enhanced && (
                    <StatItem>
                      <Brain size={16} />
                      AI Enhanced
                    </StatItem>
                  )}
                  {searchResults.query_analysis && (
                    <StatItem>
                      <TrendingUp size={16} />
                      {searchResults.query_analysis.complexity} complexity
                    </StatItem>
                  )}
                </ResultsStats>
              </ResultsHeader>

              {searchResults.query_analysis && searchMode === 'enhanced' && (
                <QueryAnalysisCard>
                  <h3 style={{ marginBottom: '1rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <Brain size={20} />
                    Query Analysis
                  </h3>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '1rem' }}>
                    <div>
                      <strong>Type:</strong> {searchResults.query_analysis.type}
                    </div>
                    <div>
                      <strong>Complexity:</strong> {searchResults.query_analysis.complexity}
                    </div>
                    <div>
                      <strong>Academic Level:</strong> {searchResults.query_analysis.academic_level}
                    </div>
                    <div>
                      <strong>Confidence:</strong> {(searchResults.query_analysis.confidence * 100).toFixed(0)}%
                    </div>
                  </div>
                  {searchResults.query_analysis.key_concepts && searchResults.query_analysis.key_concepts.length > 0 && (
                    <div style={{ marginTop: '1rem' }}>
                      <strong>Key Concepts:</strong> {searchResults.query_analysis.key_concepts.join(', ')}
                    </div>
                  )}
                </QueryAnalysisCard>
              )}

              {searchResults.result_explanation && (
                <ResultExplanationCard>
                  <h3 style={{ marginBottom: '1rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <MessageSquare size={20} />
                    AI Explanation
                  </h3>
                  <p>{searchResults.result_explanation.summary}</p>
                  {searchResults.result_explanation.quality && (
                    <div style={{ marginTop: '0.5rem', fontSize: '0.875rem', opacity: 0.8 }}>
                      Result Quality: <strong>{searchResults.result_explanation.quality}</strong>
                    </div>
                  )}
                </ResultExplanationCard>
              )}
            </>
          )}

          {isLoading && (
            <LoadingContainer>
              <LoadingSpinner size={40} />
              <p style={{ marginTop: '1rem', color: '#64748b' }}>
                {searchMode === 'enhanced' 
                  ? 'AI is analyzing your query and searching defense matrices...'
                  : 'Searching defense matrices...'
                }
              </p>
            </LoadingContainer>
          )}

          {error && (
            <EmptyState>
              <p>An error occurred while searching. Please try again.</p>
            </EmptyState>
          )}

          {searchResults && searchResults.results.length === 0 && (
            <EmptyState>
              <p>No results found for "{searchQuery}"</p>
              <p style={{ marginTop: '0.5rem', fontSize: '0.875rem' }}>
                Try adjusting your search terms, using different keywords, or enabling AI enhancement
              </p>
            </EmptyState>
          )}

          {searchResults && searchResults.results.length > 0 && (
            <ResultsList>
              {searchResults.results.map((result, index) => (
                <SearchResult
                  key={result.entry_id}
                  result={result}
                  query={searchQuery}
                  rank={index + 1}
                  searchMode={searchMode}
                  queryAnalysis={searchResults.query_analysis}
                />
              ))}
            </ResultsList>
          )}

          {searchResults && searchResults.query_suggestions && searchResults.query_suggestions.length > 0 && (
            <div style={{ marginTop: '2rem' }}>
              <h3 style={{ marginBottom: '1rem', color: '#1f2937' }}>
                {searchMode === 'enhanced' ? 'AI-Generated Suggestions' : 'Related Searches'}
              </h3>
              <QuickSuggestions>
                {searchResults.query_suggestions.map((suggestion, index) => (
                  <SuggestionChip
                    key={index}
                    onClick={() => handleSuggestionClick(suggestion)}
                  >
                    {suggestion}
                  </SuggestionChip>
                ))}
              </QuickSuggestions>
            </div>
          )}
        </ResultsSection>
      </ResultsContainer>
    </SearchContainer>
  );
}

export default Search;