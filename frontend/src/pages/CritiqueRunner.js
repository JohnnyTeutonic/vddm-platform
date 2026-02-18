import React, { useState } from 'react';
import styled from 'styled-components';
import { useMutation } from 'react-query';
import toast from 'react-hot-toast';
import {
  Play,
  Brain,
  Target,
  CheckCircle,
  AlertCircle,
  Clock,
  TrendingUp
} from 'lucide-react';

// API imports
import { runComprehensiveCritique, runTargetedCritique, getAvailableCritics } from '../services/api';

const Container = styled.div``;

const Header = styled.div`
  margin-bottom: ${props => props.theme.spacing.xl};
`;

const Title = styled.h2`
  font-size: 1.5rem;
  font-weight: 600;
  color: ${props => props.theme.colors.text};
  margin-bottom: ${props => props.theme.spacing.sm};
`;

const Description = styled.p`
  color: ${props => props.theme.colors.textSecondary};
  line-height: 1.6;
`;

const ModeSelection = styled.div`
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: ${props => props.theme.spacing.lg};
  margin-bottom: ${props => props.theme.spacing.xl};
`;

const ModeCard = styled.div`
  padding: ${props => props.theme.spacing.xl};
  background: ${props => props.selected ? props.theme.colors.primary + '10' : props.theme.colors.surface};
  border: 2px solid ${props => props.selected ? props.theme.colors.primary : props.theme.colors.border};
  border-radius: 0.75rem;
  cursor: pointer;
  transition: all 0.2s ease;

  &:hover {
    border-color: ${props => props.theme.colors.primary};
    transform: translateY(-2px);
  }
`;

const ModeIcon = styled.div`
  font-size: 2rem;
  margin-bottom: ${props => props.theme.spacing.md};
  color: ${props => props.theme.colors.primary};
`;

const ModeTitle = styled.h3`
  font-size: 1.1rem;
  font-weight: 600;
  margin-bottom: ${props => props.theme.spacing.sm};
  color: ${props => props.theme.colors.text};
`;

const ModeDescription = styled.p`
  font-size: 0.9rem;
  color: ${props => props.theme.colors.textSecondary};
  line-height: 1.5;
`;

const CriticSelection = styled.div`
  margin-bottom: ${props => props.theme.spacing.xl};
`;

const SectionTitle = styled.h3`
  font-size: 1.1rem;
  font-weight: 600;
  color: ${props => props.theme.colors.text};
  margin-bottom: ${props => props.theme.spacing.md};
`;

const CriticGrid = styled.div`
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(300px, 1fr));
  gap: ${props => props.theme.spacing.md};
`;

const CriticCard = styled.label`
  display: flex;
  align-items: flex-start;
  gap: ${props => props.theme.spacing.md};
  padding: ${props => props.theme.spacing.lg};
  background: ${props => props.checked ? props.theme.colors.primary + '10' : props.theme.colors.surface};
  border: 2px solid ${props => props.checked ? props.theme.colors.primary : props.theme.colors.border};
  border-radius: 0.5rem;
  cursor: pointer;
  transition: all 0.2s ease;

  &:hover {
    border-color: ${props => props.theme.colors.primary};
  }
`;

const Checkbox = styled.input`
  width: 1.25rem;
  height: 1.25rem;
  cursor: pointer;
  accent-color: ${props => props.theme.colors.primary};
`;

const CriticInfo = styled.div`
  flex: 1;
`;

const CriticName = styled.div`
  font-weight: 600;
  font-size: 0.95rem;
  color: ${props => props.theme.colors.text};
  margin-bottom: 0.25rem;
`;

const CriticFocus = styled.div`
  font-size: 0.8rem;
  color: ${props => props.theme.colors.textSecondary};
`;

const Actions = styled.div`
  display: flex;
  gap: ${props => props.theme.spacing.md};
  margin-top: ${props => props.theme.spacing.xl};
`;

const Button = styled.button`
  padding: ${props => props.theme.spacing.md} ${props => props.theme.spacing.xl};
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

  &:hover:not(:disabled) {
    background: ${props => props.primary ? props.theme.colors.primaryHover : props.theme.colors.primary};
    color: white;
    transform: translateY(-1px);
  }

  &:disabled {
    opacity: 0.5;
    cursor: not-allowed;
    transform: none;
  }
`;

const ProgressArea = styled.div`
  margin-top: ${props => props.theme.spacing.xl};
  padding: ${props => props.theme.spacing.xl};
  background: ${props => props.theme.colors.surface};
  border-radius: 0.75rem;
  border: 1px solid ${props => props.theme.colors.border};
`;

const ProgressHeader = styled.div`
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: ${props => props.theme.spacing.lg};
`;

const ProgressTitle = styled.h3`
  font-size: 1.1rem;
  font-weight: 600;
  color: ${props => props.theme.colors.text};
`;

const ProgressPercentage = styled.div`
  font-size: 1.5rem;
  font-weight: 700;
  color: ${props => props.theme.colors.primary};
`;

const ProgressBar = styled.div`
  width: 100%;
  height: 0.75rem;
  background: ${props => props.theme.colors.border};
  border-radius: 1rem;
  overflow: hidden;
  margin-bottom: ${props => props.theme.spacing.lg};
`;

const ProgressFill = styled.div`
  height: 100%;
  background: linear-gradient(90deg, ${props => props.theme.colors.primary}, ${props => props.theme.colors.primaryHover});
  width: ${props => props.progress}%;
  transition: width 0.3s ease;
`;

const CriticProgress = styled.div`
  display: flex;
  flex-direction: column;
  gap: ${props => props.theme.spacing.md};
`;

const CriticProgressItem = styled.div`
  display: flex;
  align-items: center;
  gap: ${props => props.theme.spacing.md};
  padding: ${props => props.theme.spacing.md};
  background: white;
  border-radius: 0.5rem;
  border: 1px solid ${props => props.theme.colors.border};
`;

const CriticStatus = styled.div`
  width: 2rem;
  height: 2rem;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  background: ${props => {
    if (props.status === 'completed') return props.theme.colors.success;
    if (props.status === 'running') return props.theme.colors.primary;
    if (props.status === 'error') return props.theme.colors.error;
    return props.theme.colors.border;
  }};
  color: white;
`;

const CriticProgressInfo = styled.div`
  flex: 1;
`;

const CriticProgressName = styled.div`
  font-weight: 600;
  font-size: 0.9rem;
  color: ${props => props.theme.colors.text};
`;

const CriticProgressStatus = styled.div`
  font-size: 0.8rem;
  color: ${props => props.theme.colors.textSecondary};
`;

const critics = [
  {
    id: 'methodological_assassin',
    name: 'Methodological Assassin',
    focus: 'Sample sizes, experimental design, statistical validity',
    description: 'Ruthlessly examines methodology for flaws'
  },
  {
    id: 'logical_destructor',
    name: 'Logical Destructor',
    focus: 'Argument structure, fallacies, reasoning gaps',
    description: 'Systematically dismantles logical structure'
  },
  {
    id: 'evidence_fundamentalist',
    name: 'Evidence Fundamentalist',
    focus: 'Data quality, replication, evidence strength',
    description: 'Demands bulletproof evidence'
  },
  {
    id: 'historical_skeptic',
    name: 'Historical Skeptic',
    focus: 'Precedents, context, prior work',
    description: 'Challenges historical accuracy'
  },
  {
    id: 'devils_advocate',
    name: "Devil's Advocate",
    focus: 'Contrarian positions, alternatives',
    description: 'Presents strongest counterarguments'
  }
];

function CritiqueRunner({ paperId, paper, onComplete }) {
  const [mode, setMode] = useState('comprehensive');
  const [selectedCritics, setSelectedCritics] = useState(critics.map(c => c.id));
  const [isRunning, setIsRunning] = useState(false);
  const [progress, setProgress] = useState(0);
  const [criticProgress, setCriticProgress] = useState({});

  const comprehensiveMutation = useMutation(
    (data) => runComprehensiveCritique(paperId, data),
    {
      onSuccess: (data) => {
        setProgress(100);
        toast.success('Comprehensive critique completed!');
        setTimeout(() => {
          setIsRunning(false);
          if (onComplete) onComplete(data);
        }, 1000);
      },
      onError: (error) => {
        toast.error('Critique generation failed');
        setIsRunning(false);
      }
    }
  );

  const targetedMutation = useMutation(
    (data) => runTargetedCritique(paperId, data),
    {
      onSuccess: (data) => {
        setProgress(100);
        toast.success('Targeted critique completed!');
        setTimeout(() => {
          setIsRunning(false);
          if (onComplete) onComplete(data);
        }, 1000);
      },
      onError: (error) => {
        toast.error('Critique generation failed');
        setIsRunning(false);
      }
    }
  );

  const handleToggleCritic = (criticId) => {
    setSelectedCritics(prev => {
      if (prev.includes(criticId)) {
        return prev.filter(id => id !== criticId);
      } else {
        return [...prev, criticId];
      }
    });
  };

  const handleRunCritique = async () => {
    if (selectedCritics.length === 0) {
      toast.error('Please select at least one critic');
      return;
    }

    setIsRunning(true);
    setProgress(0);
    
    // Initialize critic progress
    const initialProgress = {};
    selectedCritics.forEach(id => {
      initialProgress[id] = { status: 'pending', message: 'Waiting...' };
    });
    setCriticProgress(initialProgress);

    // Simulate progress updates
    const interval = setInterval(() => {
      setProgress(prev => {
        if (prev >= 90) {
          clearInterval(interval);
          return prev;
        }
        return prev + 10;
      });
    }, 2000);

    // Run critique
    if (mode === 'comprehensive') {
      comprehensiveMutation.mutate({
        includeDefenseMatrix: true,
        saveResults: true
      });
    } else {
      targetedMutation.mutate({
        focusAreas: selectedCritics.map(id => critics.find(c => c.id === id)?.focus.split(',')[0].toLowerCase()),
        saveResults: true
      });
    }
  };

  return (
    <Container>
      {!isRunning ? (
        <>
          <Header>
            <Title>Run Adversarial Analysis</Title>
            <Description>
              Deploy specialized AI critics to systematically attack your research and identify potential vulnerabilities.
              This comprehensive analysis will help you build robust defenses before publication.
            </Description>
          </Header>

          <ModeSelection>
            <ModeCard 
              selected={mode === 'comprehensive'}
              onClick={() => setMode('comprehensive')}
            >
              <ModeIcon><Brain size={32} /></ModeIcon>
              <ModeTitle>Comprehensive Analysis</ModeTitle>
              <ModeDescription>
                Deploy all critics for complete vulnerability assessment across all research dimensions.
                Recommended for initial analysis.
              </ModeDescription>
            </ModeCard>

            <ModeCard 
              selected={mode === 'targeted'}
              onClick={() => setMode('targeted')}
            >
              <ModeIcon><Target size={32} /></ModeIcon>
              <ModeTitle>Targeted Analysis</ModeTitle>
              <ModeDescription>
                Select specific critics to focus on particular aspects of your research.
                Useful for iterative refinement.
              </ModeDescription>
            </ModeCard>
          </ModeSelection>

          <CriticSelection>
            <SectionTitle>Select Critics (The "Fatal Five")</SectionTitle>
            <CriticGrid>
              {critics.map(critic => (
                <CriticCard 
                  key={critic.id}
                  checked={selectedCritics.includes(critic.id)}
                >
                  <Checkbox
                    type="checkbox"
                    checked={selectedCritics.includes(critic.id)}
                    onChange={() => handleToggleCritic(critic.id)}
                  />
                  <CriticInfo>
                    <CriticName>{critic.name}</CriticName>
                    <CriticFocus>{critic.focus}</CriticFocus>
                  </CriticInfo>
                </CriticCard>
              ))}
            </CriticGrid>
          </CriticSelection>

          <Actions>
            <Button
              primary
              onClick={handleRunCritique}
              disabled={selectedCritics.length === 0}
            >
              <Play size={18} />
              Run {mode === 'comprehensive' ? 'Comprehensive' : 'Targeted'} Critique
            </Button>
            <Button onClick={() => setSelectedCritics(critics.map(c => c.id))}>
              Select All
            </Button>
            <Button onClick={() => setSelectedCritics([])}>
              Clear Selection
            </Button>
          </Actions>
        </>
      ) : (
        <ProgressArea>
          <ProgressHeader>
            <ProgressTitle>Adversarial Analysis in Progress...</ProgressTitle>
            <ProgressPercentage>{Math.round(progress)}%</ProgressPercentage>
          </ProgressHeader>

          <ProgressBar>
            <ProgressFill progress={progress} />
          </ProgressBar>

          <CriticProgress>
            {selectedCritics.map(criticId => {
              const critic = critics.find(c => c.id === criticId);
              const status = criticProgress[criticId];
              
              return (
                <CriticProgressItem key={criticId}>
                  <CriticStatus status={status?.status || 'pending'}>
                    {status?.status === 'completed' && <CheckCircle size={16} />}
                    {status?.status === 'running' && <Clock size={16} />}
                    {status?.status === 'error' && <AlertCircle size={16} />}
                    {status?.status === 'pending' && <Brain size={16} />}
                  </CriticStatus>
                  <CriticProgressInfo>
                    <CriticProgressName>{critic.name}</CriticProgressName>
                    <CriticProgressStatus>
                      {status?.message || 'Waiting to start...'}
                    </CriticProgressStatus>
                  </CriticProgressInfo>
                </CriticProgressItem>
              );
            })}
          </CriticProgress>
        </ProgressArea>
      )}
    </Container>
  );
}

export default CritiqueRunner;

