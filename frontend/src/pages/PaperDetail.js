import React, { useState, useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';
import styled from 'styled-components';
import { 
  ArrowLeft, 
  Download, 
  Share2, 
  Eye, 
  MessageSquare, 
  Shield, 
  Brain,
  BarChart3,
  Users,
  Clock,
  CheckCircle,
  AlertTriangle,
  Zap,
  BookOpen
} from 'lucide-react';
import { useQuery } from 'react-query';
import toast from 'react-hot-toast';

// API imports
import { getPaper, getDefenseStats, getCritiqueHistory } from '../services/api';

// Components
import LoadingSpinner from '../components/LoadingSpinner';
import DefenseMatrix from '../components/DefenseMatrix';
import CritiqueVisualization from '../components/CritiqueVisualization';
import CollaborationPanel from '../components/CollaborationPanel';

const Container = styled.div`
  max-width: 1400px;
  margin: 0 auto;
  padding: 2rem;
`;

const Header = styled.div`
  display: flex;
  align-items: center;
  gap: 1rem;
  margin-bottom: 2rem;
`;

const BackButton = styled(Link)`
  display: flex;
  align-items: center;
  gap: 0.5rem;
  color: ${props => props.theme.colors.textSecondary};
  text-decoration: none;
  padding: 0.5rem;
  border-radius: 0.5rem;
  transition: all 0.2s ease;
  
  &:hover {
    background: ${props => props.theme.colors.surface};
    color: ${props => props.theme.colors.primary};
  }
`;

const PaperHeader = styled.div`
  background: white;
  border-radius: 1rem;
  padding: 2rem;
  margin-bottom: 2rem;
  border: 1px solid ${props => props.theme.colors.border};
`;

const PaperTitle = styled.h1`
  font-size: 2.5rem;
  font-weight: 700;
  color: ${props => props.theme.colors.text};
  margin-bottom: 1rem;
  line-height: 1.2;
`;

const PaperMeta = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 2rem;
  margin-bottom: 1.5rem;
  color: ${props => props.theme.colors.textSecondary};
`;

const MetaItem = styled.div`
  display: flex;
  align-items: center;
  gap: 0.5rem;
`;

const PaperActions = styled.div`
  display: flex;
  gap: 1rem;
  flex-wrap: wrap;
`;

const ActionButton = styled.button`
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.75rem 1.5rem;
  border: 1px solid ${props => props.theme.colors.border};
  background: ${props => props.primary ? props.theme.colors.primary : 'white'};
  color: ${props => props.primary ? 'white' : props.theme.colors.text};
  border-radius: 0.5rem;
  font-weight: 500;
  cursor: pointer;
  transition: all 0.2s ease;
  
  &:hover {
    background: ${props => props.primary ? props.theme.colors.primaryHover : props.theme.colors.surface};
    border-color: ${props => props.theme.colors.primary};
  }
`;

const ContentGrid = styled.div`
  display: grid;
  grid-template-columns: 2fr 1fr;
  gap: 2rem;
  
  @media (max-width: 1024px) {
    grid-template-columns: 1fr;
  }
`;

const MainContent = styled.div`
  display: flex;
  flex-direction: column;
  gap: 2rem;
`;

const Sidebar = styled.div`
  display: flex;
  flex-direction: column;
  gap: 2rem;
`;

const Section = styled.div`
  background: white;
  border-radius: 1rem;
  padding: 2rem;
  border: 1px solid ${props => props.theme.colors.border};
`;

const SectionTitle = styled.h2`
  font-size: 1.5rem;
  font-weight: 600;
  margin-bottom: 1.5rem;
  color: ${props => props.theme.colors.text};
  display: flex;
  align-items: center;
  gap: 0.5rem;
`;

const Abstract = styled.p`
  line-height: 1.7;
  color: ${props => props.theme.colors.text};
  font-size: 1.1rem;
`;

const StatsGrid = styled.div`
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 1rem;
`;

const StatCard = styled.div`
  background: ${props => props.theme.colors.surface};
  padding: 1.5rem;
  border-radius: 0.75rem;
  text-align: center;
`;

const StatNumber = styled.div`
  font-size: 2rem;
  font-weight: 700;
  color: ${props => props.theme.colors.primary};
  margin-bottom: 0.5rem;
`;

const StatLabel = styled.div`
  color: ${props => props.theme.colors.textSecondary};
  font-size: 0.9rem;
`;

const StatusBadge = styled.div`
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.5rem 1rem;
  border-radius: 2rem;
  font-size: 0.9rem;
  font-weight: 500;
  background: ${props => {
    switch (props.status) {
      case 'validated': return props.theme.colors.success + '20';
      case 'in-review': return props.theme.colors.warning + '20';
      case 'draft': return props.theme.colors.textSecondary + '20';
      default: return props.theme.colors.surface;
    }
  }};
  color: ${props => {
    switch (props.status) {
      case 'validated': return props.theme.colors.success;
      case 'in-review': return props.theme.colors.warning;
      case 'draft': return props.theme.colors.textSecondary;
      default: return props.theme.colors.text;
    }
  }};
`;

const TabContainer = styled.div`
  border-bottom: 1px solid ${props => props.theme.colors.border};
  margin-bottom: 2rem;
`;

const TabList = styled.div`
  display: flex;
  gap: 0;
`;

const Tab = styled.button`
  padding: 1rem 1.5rem;
  border: none;
  background: none;
  color: ${props => props.active ? props.theme.colors.primary : props.theme.colors.textSecondary};
  font-weight: ${props => props.active ? '600' : '400'};
  border-bottom: 2px solid ${props => props.active ? props.theme.colors.primary : 'transparent'};
  cursor: pointer;
  transition: all 0.2s ease;
  
  &:hover {
    color: ${props => props.theme.colors.primary};
  }
`;

const PaperDetail = () => {
  const { id } = useParams();
  const [activeTab, setActiveTab] = useState('overview');

  // Fetch paper data
  const { data: paper, isLoading: paperLoading, error: paperError } = useQuery(
    ['paper', id],
    () => getPaper(id),
    { enabled: !!id }
  );

  // Fetch defense statistics
  const { data: defenseStats, isLoading: statsLoading } = useQuery(
    ['defenseStats', id],
    () => getDefenseStats(id),
    { enabled: !!id }
  );

  // Fetch critique history
  const { data: critiqueHistory, isLoading: critiqueLoading, refetch: refetchCritiques } = useQuery(
    ['critiqueHistory', id],
    () => getCritiqueHistory(id),
    { enabled: !!id }
  );

  const handleShare = async () => {
    try {
      await navigator.share({
        title: paper?.title,
        text: paper?.abstract?.substring(0, 200) + '...',
        url: window.location.href
      });
    } catch (error) {
      // Fallback to clipboard
      navigator.clipboard.writeText(window.location.href);
      toast.success('Link copied to clipboard');
    }
  };

  const handleDownload = () => {
    // Implement PDF download
    toast.success('Download started');
  };

  if (paperLoading) {
    return (
      <Container>
        <LoadingSpinner />
      </Container>
    );
  }

  if (paperError) {
    return (
      <Container>
        <div>Error loading paper: {paperError.message}</div>
      </Container>
    );
  }

  if (!paper) {
    return (
      <Container>
        <div>Paper not found</div>
      </Container>
    );
  }

  const getStatusIcon = (status) => {
    switch (status) {
      case 'validated': return <CheckCircle size={16} />;
      case 'in-review': return <Clock size={16} />;
      case 'draft': return <AlertTriangle size={16} />;
      default: return null;
    }
  };

  return (
    <Container>
      <Header>
        <BackButton to="/papers">
          <ArrowLeft size={20} />
          Back to Papers
        </BackButton>
      </Header>

      <PaperHeader>
        <PaperTitle>{paper.title}</PaperTitle>
        
        <PaperMeta>
          <MetaItem>
            <Users size={16} />
            {paper.authors?.join(', ') || 'Unknown Author'}
          </MetaItem>
          <MetaItem>
            <Clock size={16} />
            {new Date(paper.created_at).toLocaleDateString()}
          </MetaItem>
          <MetaItem>
            <Eye size={16} />
            {paper.view_count || 0} views
          </MetaItem>
          <StatusBadge status={paper.status}>
            {getStatusIcon(paper.status)}
            {paper.status || 'draft'}
          </StatusBadge>
        </PaperMeta>

        <PaperActions>
          <ActionButton primary onClick={() => setActiveTab('defense')}>
            <Shield size={16} />
            View Defense Matrix
          </ActionButton>
          <ActionButton onClick={() => setActiveTab('critique')}>
            <Brain size={16} />
            AI Critique Analysis
          </ActionButton>
          <ActionButton onClick={handleDownload}>
            <Download size={16} />
            Download PDF
          </ActionButton>
          <ActionButton onClick={handleShare}>
            <Share2 size={16} />
            Share
          </ActionButton>
        </PaperActions>
      </PaperHeader>

      <TabContainer>
        <TabList>
          <Tab 
            active={activeTab === 'overview'} 
            onClick={() => setActiveTab('overview')}
          >
            Overview
          </Tab>
          <Tab 
            active={activeTab === 'defense'} 
            onClick={() => setActiveTab('defense')}
          >
            Defense Matrix
          </Tab>
          <Tab 
            active={activeTab === 'critique'} 
            onClick={() => setActiveTab('critique')}
          >
            AI Critique
          </Tab>
          <Tab 
            active={activeTab === 'collaboration'} 
            onClick={() => setActiveTab('collaboration')}
          >
            Collaboration
          </Tab>
        </TabList>
      </TabContainer>

      <ContentGrid>
        <MainContent>
          {activeTab === 'overview' && (
            <Section>
              <SectionTitle>
                <BookOpen size={20} />
                Abstract
              </SectionTitle>
              <Abstract>
                {paper.abstract || 'No abstract available.'}
              </Abstract>
            </Section>
          )}

          {activeTab === 'defense' && (
            <DefenseMatrix paperId={id} />
          )}

          {activeTab === 'critique' && (
            <CritiqueVisualization 
              paperId={id} 
              critiqueHistory={critiqueHistory} 
              loading={critiqueLoading}
              onRefresh={refetchCritiques}
            />
          )}

          {activeTab === 'collaboration' && (
            <CollaborationPanel paperId={id} />
          )}
        </MainContent>

        <Sidebar>
          <Section>
            <SectionTitle>
              <BarChart3 size={20} />
              Defense Statistics
            </SectionTitle>
            {statsLoading ? (
              <LoadingSpinner size="small" />
            ) : (
              <StatsGrid>
                <StatCard>
                  <StatNumber>{defenseStats?.total_defenses || 0}</StatNumber>
                  <StatLabel>Total Defenses</StatLabel>
                </StatCard>
                <StatCard>
                  <StatNumber>
                    {defenseStats?.category_breakdown?.length || 0}
                  </StatNumber>
                  <StatLabel>Categories</StatLabel>
                </StatCard>
                <StatCard>
                  <StatNumber>
                    {defenseStats?.avg_confidence || '0.0'}
                  </StatNumber>
                  <StatLabel>Avg Confidence</StatLabel>
                </StatCard>
                <StatCard>
                  <StatNumber>
                    {critiqueHistory?.consensus_assessments || 0}
                  </StatNumber>
                  <StatLabel>AI Assessments</StatLabel>
                </StatCard>
              </StatsGrid>
            )}
          </Section>

          <Section>
            <SectionTitle>
              <Zap size={20} />
              Recent Activity
            </SectionTitle>
            <div>
              {/* Recent activity feed would go here */}
              <p style={{ color: '#64748b' }}>
                Activity feed coming soon...
              </p>
            </div>
          </Section>

          <Section>
            <SectionTitle>
              <MessageSquare size={20} />
              Quick Actions
            </SectionTitle>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <ActionButton onClick={() => {
                setActiveTab('critique');
                // The CritiqueVisualization component will handle the actual generation
              }}>
                <Brain size={16} />
                Run New AI Critique
              </ActionButton>
              <ActionButton onClick={() => setActiveTab('defense')}>
                <Shield size={16} />
                Add Defense Entry
              </ActionButton>
              <ActionButton onClick={() => setActiveTab('collaboration')}>
                <Users size={16} />
                Invite Collaborators
              </ActionButton>
            </div>
          </Section>
        </Sidebar>
      </ContentGrid>
    </Container>
  );
};

export default PaperDetail;
