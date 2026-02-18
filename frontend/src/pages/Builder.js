import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import styled from 'styled-components';
import { useQuery } from 'react-query';
import toast from 'react-hot-toast';
import {
  Brain,
  Shield,
  FileText,
  Play,
  CheckCircle,
  AlertCircle,
  TrendingUp,
  List,
  Edit3
} from 'lucide-react';

// API imports
import { getPaper, getCritiques } from '../services/api';

// Component imports
import LoadingSpinner from '../components/LoadingSpinner';
import CritiqueRunner from './CritiqueRunner';
import CritiqueList from '../components/CritiqueList';
import DefenseEditor from './DefenseEditor';

const Container = styled.div`
  max-width: 1600px;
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
  display: flex;
  align-items: center;
  gap: ${props => props.theme.spacing.md};
`;

const Subtitle = styled.p`
  font-size: 1.1rem;
  color: ${props => props.theme.colors.textSecondary};
  margin-bottom: ${props => props.theme.spacing.md};
`;

const PaperInfo = styled.div`
  background: ${props => props.theme.colors.surface};
  border: 1px solid ${props => props.theme.colors.border};
  border-radius: 0.75rem;
  padding: ${props => props.theme.spacing.lg};
  margin-bottom: ${props => props.theme.spacing.xl};
`;

const PaperTitle = styled.h2`
  font-size: 1.3rem;
  font-weight: 600;
  color: ${props => props.theme.colors.text};
  margin-bottom: ${props => props.theme.spacing.sm};
`;

const PaperMeta = styled.div`
  display: flex;
  gap: ${props => props.theme.spacing.lg};
  color: ${props => props.theme.colors.textSecondary};
  font-size: 0.9rem;
  margin-top: ${props => props.theme.spacing.sm};
`;

const WorkflowTabs = styled.div`
  display: flex;
  gap: ${props => props.theme.spacing.md};
  margin-bottom: ${props => props.theme.spacing.xl};
  border-bottom: 2px solid ${props => props.theme.colors.border};
`;

const Tab = styled.button`
  padding: ${props => props.theme.spacing.md} ${props => props.theme.spacing.lg};
  background: none;
  border: none;
  border-bottom: 3px solid ${props => props.active ? props.theme.colors.primary : 'transparent'};
  color: ${props => props.active ? props.theme.colors.primary : props.theme.colors.textSecondary};
  font-weight: ${props => props.active ? '600' : '400'};
  font-size: 1rem;
  cursor: pointer;
  transition: all 0.2s ease;
  display: flex;
  align-items: center;
  gap: ${props => props.theme.spacing.sm};
  margin-bottom: -2px;

  &:hover {
    color: ${props => props.theme.colors.primary};
  }

  &:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }
`;

const TabBadge = styled.span`
  background: ${props => props.active ? props.theme.colors.primary : props.theme.colors.border};
  color: ${props => props.active ? 'white' : props.theme.colors.textSecondary};
  padding: 0.125rem 0.5rem;
  border-radius: 1rem;
  font-size: 0.75rem;
  font-weight: 600;
`;

const WorkflowSteps = styled.div`
  display: flex;
  gap: ${props => props.theme.spacing.md};
  margin-bottom: ${props => props.theme.spacing.xl};
  padding: ${props => props.theme.spacing.lg};
  background: ${props => props.theme.colors.surface};
  border-radius: 0.75rem;
  border: 1px solid ${props => props.theme.colors.border};
`;

const Step = styled.div`
  flex: 1;
  display: flex;
  align-items: center;
  gap: ${props => props.theme.spacing.sm};
  padding: ${props => props.theme.spacing.md};
  background: ${props => props.completed ? props.theme.colors.success + '20' : 
                          props.active ? props.theme.colors.primary + '20' : 'transparent'};
  border-radius: 0.5rem;
  border: 2px solid ${props => props.completed ? props.theme.colors.success : 
                                props.active ? props.theme.colors.primary : 'transparent'};
`;

const StepIcon = styled.div`
  width: 2rem;
  height: 2rem;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  background: ${props => props.completed ? props.theme.colors.success : 
                          props.active ? props.theme.colors.primary : props.theme.colors.border};
  color: white;
`;

const StepContent = styled.div`
  flex: 1;
`;

const StepTitle = styled.div`
  font-weight: 600;
  font-size: 0.9rem;
  color: ${props => props.theme.colors.text};
`;

const StepSubtitle = styled.div`
  font-size: 0.75rem;
  color: ${props => props.theme.colors.textSecondary};
`;

const ContentArea = styled.div`
  background: white;
  border-radius: 0.75rem;
  border: 1px solid ${props => props.theme.colors.border};
  padding: ${props => props.theme.spacing.xl};
  min-height: 500px;
`;

const EmptyState = styled.div`
  text-align: center;
  padding: ${props => props.theme.spacing.xxl};
  color: ${props => props.theme.colors.textSecondary};
`;

const EmptyIcon = styled.div`
  font-size: 3rem;
  margin-bottom: ${props => props.theme.spacing.md};
  opacity: 0.5;
`;

function Builder() {
  const { paperId } = useParams();
  const navigate = useNavigate();
  
  const [activeTab, setActiveTab] = useState('critique');
  const [selectedCritique, setSelectedCritique] = useState(null);
  const [selectedDefense, setSelectedDefense] = useState(null);
  
  // Fetch paper details
  const { data: paper, isLoading: paperLoading } = useQuery(
    ['paper', paperId],
    () => getPaper(paperId),
    { enabled: !!paperId }
  );

  // Fetch critique history
  const { data: critiques, isLoading: critiquesLoading, refetch: refetchCritiques } = useQuery(
    ['critiques', paperId],
    () => getCritiques(paperId),
    { enabled: !!paperId }
  );

  // Workflow steps
  const steps = [
    {
      id: 'critique',
      title: 'Run Adversarial Analysis',
      subtitle: 'Generate AI critiques',
      icon: Brain,
      completed: critiques?.length > 0
    },
    {
      id: 'review',
      title: 'Review Objections',
      subtitle: 'Triage and prioritize',
      icon: List,
      completed: false
    },
    {
      id: 'defend',
      title: 'Create Defenses',
      subtitle: 'Write responses',
      icon: Shield,
      completed: false
    },
    {
      id: 'validate',
      title: 'Test & Validate',
      subtitle: 'Verify effectiveness',
      icon: CheckCircle,
      completed: false
    }
  ];

  const handleCritiqueComplete = () => {
    refetchCritiques();
    setActiveTab('review');
    toast.success('Adversarial analysis complete!');
  };

  const handleCreateDefense = (objection) => {
    setSelectedDefense(objection);
    setActiveTab('defend');
  };

  if (paperLoading) {
    return (
      <Container>
        <LoadingSpinner />
      </Container>
    );
  }

  if (!paper) {
    return (
      <Container>
        <EmptyState>
          <EmptyIcon><AlertCircle size={48} /></EmptyIcon>
          <h3>Paper not found</h3>
          <p>The requested paper could not be loaded.</p>
        </EmptyState>
      </Container>
    );
  }

  return (
    <Container>
      <Header>
        <Title>
          <Brain size={32} />
          Defense Matrix Builder
        </Title>
        <Subtitle>
          Systematically harden your research through adversarial AI testing
        </Subtitle>
      </Header>

      <PaperInfo>
        <PaperTitle>{paper.title}</PaperTitle>
        <PaperMeta>
          <span>📄 {paper.authors?.join(', ') || 'Unknown authors'}</span>
          <span>📊 {paper.total_defenses || 0} defenses</span>
          <span>🔍 {critiques?.length || 0} critique sessions</span>
        </PaperMeta>
      </PaperInfo>

      <WorkflowSteps>
        {steps.map((step, index) => (
          <Step 
            key={step.id}
            active={activeTab === step.id}
            completed={step.completed}
          >
            <StepIcon active={activeTab === step.id} completed={step.completed}>
              {step.completed ? (
                <CheckCircle size={16} />
              ) : (
                <step.icon size={16} />
              )}
            </StepIcon>
            <StepContent>
              <StepTitle>{step.title}</StepTitle>
              <StepSubtitle>{step.subtitle}</StepSubtitle>
            </StepContent>
          </Step>
        ))}
      </WorkflowSteps>

      <WorkflowTabs>
        <Tab 
          active={activeTab === 'critique'} 
          onClick={() => setActiveTab('critique')}
        >
          <Brain size={18} />
          Adversarial Analysis
          {critiques?.length > 0 && (
            <TabBadge active={activeTab === 'critique'}>
              {critiques.length}
            </TabBadge>
          )}
        </Tab>
        
        <Tab 
          active={activeTab === 'review'} 
          onClick={() => setActiveTab('review')}
          disabled={!critiques || critiques.length === 0}
        >
          <List size={18} />
          Review Critiques
          <TabBadge active={activeTab === 'review'}>
            {critiques?.reduce((sum, c) => sum + (c.objections?.length || 0), 0) || 0}
          </TabBadge>
        </Tab>
        
        <Tab 
          active={activeTab === 'defend'} 
          onClick={() => setActiveTab('defend')}
        >
          <Edit3 size={18} />
          Create Defenses
          <TabBadge active={activeTab === 'defend'}>
            {paper.total_defenses || 0}
          </TabBadge>
        </Tab>
        
        <Tab 
          active={activeTab === 'validate'} 
          onClick={() => setActiveTab('validate')}
        >
          <TrendingUp size={18} />
          Validate
        </Tab>
      </WorkflowTabs>

      <ContentArea>
        {activeTab === 'critique' && (
          <CritiqueRunner 
            paperId={paperId}
            paper={paper}
            onComplete={handleCritiqueComplete}
          />
        )}
        
        {activeTab === 'review' && (
          <CritiqueList 
            paperId={paperId}
            critiques={critiques}
            onCreateDefense={handleCreateDefense}
          />
        )}
        
        {activeTab === 'defend' && (
          <DefenseEditor 
            paperId={paperId}
            paper={paper}
            initialObjection={selectedDefense}
          />
        )}
        
        {activeTab === 'validate' && (
          <EmptyState>
            <EmptyIcon><TrendingUp size={48} /></EmptyIcon>
            <h3>Validation Tools</h3>
            <p>Test your defense responses against AI critics</p>
            <p style={{ fontSize: '0.875rem', marginTop: '0.5rem' }}>
              Coming soon: AI-powered response testing and quality assessment
            </p>
          </EmptyState>
        )}
      </ContentArea>
    </Container>
  );
}

export default Builder;

