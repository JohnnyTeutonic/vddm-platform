import React, { useState, useEffect } from 'react';
import styled from 'styled-components';
import { 
  Users, 
  UserPlus, 
  MessageSquare, 
  Edit3, 
  Eye, 
  Clock,
  CheckCircle,
  AlertCircle,
  Send,
  Settings
} from 'lucide-react';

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
  justify-content: space-between;
  align-items: center;
  margin-bottom: 2rem;
`;

const Title = styled.h2`
  font-size: 1.5rem;
  font-weight: 600;
  color: ${props => props.theme.colors.text};
  display: flex;
  align-items: center;
  gap: 0.5rem;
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

const CollaboratorsList = styled.div`
  display: flex;
  flex-direction: column;
  gap: 1rem;
`;

const CollaboratorCard = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 1rem;
  border: 1px solid ${props => props.theme.colors.border};
  border-radius: 0.75rem;
  transition: all 0.2s ease;
  
  &:hover {
    border-color: ${props => props.theme.colors.primary};
    box-shadow: 0 2px 8px rgba(0, 0, 0, 0.1);
  }
`;

const CollaboratorInfo = styled.div`
  display: flex;
  align-items: center;
  gap: 1rem;
`;

const Avatar = styled.div`
  width: 40px;
  height: 40px;
  border-radius: 50%;
  background: ${props => props.theme.colors.primary};
  display: flex;
  align-items: center;
  justify-content: center;
  color: white;
  font-weight: 600;
  font-size: 1.1rem;
`;

const CollaboratorDetails = styled.div``;

const CollaboratorName = styled.div`
  font-weight: 600;
  color: ${props => props.theme.colors.text};
  margin-bottom: 0.25rem;
`;

const CollaboratorRole = styled.div`
  font-size: 0.9rem;
  color: ${props => props.theme.colors.textSecondary};
`;

const StatusIndicator = styled.div`
  display: flex;
  align-items: center;
  gap: 0.5rem;
  font-size: 0.9rem;
  color: ${props => {
    switch (props.status) {
      case 'online': return props.theme.colors.success;
      case 'editing': return props.theme.colors.warning;
      case 'offline': return props.theme.colors.textSecondary;
      default: return props.theme.colors.textSecondary;
    }
  }};
`;

const StatusDot = styled.div`
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: ${props => {
    switch (props.status) {
      case 'online': return props.theme.colors.success;
      case 'editing': return props.theme.colors.warning;
      case 'offline': return props.theme.colors.textSecondary;
      default: return props.theme.colors.textSecondary;
    }
  }};
`;

const ActivityFeed = styled.div`
  max-height: 400px;
  overflow-y: auto;
`;

const ActivityItem = styled.div`
  display: flex;
  gap: 1rem;
  padding: 1rem;
  border-bottom: 1px solid ${props => props.theme.colors.border};
  
  &:last-child {
    border-bottom: none;
  }
`;

const ActivityIcon = styled.div`
  width: 32px;
  height: 32px;
  border-radius: 50%;
  background: ${props => props.theme.colors.surface};
  display: flex;
  align-items: center;
  justify-content: center;
  color: ${props => props.theme.colors.primary};
  flex-shrink: 0;
`;

const ActivityContent = styled.div`
  flex: 1;
`;

const ActivityText = styled.div`
  color: ${props => props.theme.colors.text};
  margin-bottom: 0.25rem;
  line-height: 1.4;
`;

const ActivityTime = styled.div`
  font-size: 0.8rem;
  color: ${props => props.theme.colors.textSecondary};
`;

const ChatContainer = styled.div`
  display: flex;
  flex-direction: column;
  height: 400px;
`;

const ChatMessages = styled.div`
  flex: 1;
  overflow-y: auto;
  padding: 1rem;
  background: ${props => props.theme.colors.surface};
  border-radius: 0.5rem;
  margin-bottom: 1rem;
`;

const ChatMessage = styled.div`
  margin-bottom: 1rem;
  display: flex;
  gap: 0.75rem;
`;

const MessageAvatar = styled.div`
  width: 32px;
  height: 32px;
  border-radius: 50%;
  background: ${props => props.theme.colors.primary};
  display: flex;
  align-items: center;
  justify-content: center;
  color: white;
  font-weight: 600;
  font-size: 0.9rem;
  flex-shrink: 0;
`;

const MessageContent = styled.div`
  flex: 1;
`;

const MessageHeader = styled.div`
  display: flex;
  align-items: center;
  gap: 0.5rem;
  margin-bottom: 0.25rem;
`;

const MessageAuthor = styled.span`
  font-weight: 600;
  color: ${props => props.theme.colors.text};
  font-size: 0.9rem;
`;

const MessageTime = styled.span`
  font-size: 0.8rem;
  color: ${props => props.theme.colors.textSecondary};
`;

const MessageText = styled.div`
  color: ${props => props.theme.colors.text};
  line-height: 1.4;
  font-size: 0.9rem;
`;

const ChatInput = styled.div`
  display: flex;
  gap: 0.5rem;
`;

const MessageInput = styled.input`
  flex: 1;
  padding: 0.75rem 1rem;
  border: 1px solid ${props => props.theme.colors.border};
  border-radius: 0.5rem;
  font-size: 0.9rem;
  
  &:focus {
    outline: none;
    border-color: ${props => props.theme.colors.primary};
    box-shadow: 0 0 0 3px ${props => props.theme.colors.primary}20;
  }
`;

const SendButton = styled.button`
  padding: 0.75rem 1rem;
  background: ${props => props.theme.colors.primary};
  color: white;
  border: none;
  border-radius: 0.5rem;
  cursor: pointer;
  transition: all 0.2s ease;
  
  &:hover {
    background: ${props => props.theme.colors.primaryHover};
  }
  
  &:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }
`;

const InviteButton = styled.button`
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

const EmptyState = styled.div`
  text-align: center;
  padding: 2rem;
  color: ${props => props.theme.colors.textSecondary};
`;

const CollaborationPanel = ({ paperId }) => {
  const [activeTab, setActiveTab] = useState('collaborators');
  const [message, setMessage] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  // Mock data - in real app, this would come from API
  const collaborators = [
    {
      id: 1,
      name: 'Jonathan Reich',
      email: 'jonathanreich100@gmail.com',
      role: 'Owner',
      status: 'editing',
      avatar: 'JR'
    },
    {
      id: 2,
      name: 'Dr. Sarah Chen',
      email: 'sarah.chen@university.edu',
      role: 'Collaborator',
      status: 'online',
      avatar: 'SC'
    },
    {
      id: 3,
      name: 'Prof. Michael Brown',
      email: 'm.brown@research.org',
      role: 'Reviewer',
      status: 'offline',
      avatar: 'MB'
    }
  ];

  const activities = [
    {
      id: 1,
      type: 'edit',
      user: 'Jonathan Reich',
      action: 'updated the defense matrix with 3 new philosophical objections',
      time: '2 minutes ago',
      icon: Edit3
    },
    {
      id: 2,
      type: 'comment',
      user: 'Dr. Sarah Chen',
      action: 'added a comment on the methodology section',
      time: '15 minutes ago',
      icon: MessageSquare
    },
    {
      id: 3,
      type: 'view',
      user: 'Prof. Michael Brown',
      action: 'viewed the paper',
      time: '1 hour ago',
      icon: Eye
    },
    {
      id: 4,
      type: 'critique',
      user: 'AI System',
      action: 'completed multi-LLM consensus analysis',
      time: '2 hours ago',
      icon: CheckCircle
    }
  ];

  const chatMessages = [
    {
      id: 1,
      author: 'Dr. Sarah Chen',
      avatar: 'SC',
      text: 'The new defense entries look great! The philosophical section is particularly strong.',
      time: '10:30 AM'
    },
    {
      id: 2,
      author: 'Jonathan Reich',
      avatar: 'JR',
      text: 'Thanks! I used the multi-LLM consensus system to validate each entry. The confidence scores are all above 0.8.',
      time: '10:32 AM'
    },
    {
      id: 3,
      author: 'Prof. Michael Brown',
      avatar: 'MB',
      text: 'Impressive work. The systematic approach to objection handling is exactly what academic publishing needs.',
      time: '10:45 AM'
    }
  ];

  const handleSendMessage = () => {
    if (!message.trim()) return;
    
    // In real app, send message via WebSocket or API
    console.log('Sending message:', message);
    setMessage('');
  };

  const handleInviteCollaborator = () => {
    // In real app, open invite modal
    console.log('Inviting collaborator');
  };

  const getStatusText = (status) => {
    switch (status) {
      case 'online': return 'Online';
      case 'editing': return 'Editing';
      case 'offline': return 'Offline';
      default: return 'Unknown';
    }
  };

  return (
    <Container>
      <Header>
        <Title>
          <Users size={20} />
          Collaboration
        </Title>
        <InviteButton onClick={handleInviteCollaborator}>
          <UserPlus size={16} />
          Invite
        </InviteButton>
      </Header>

      <TabContainer>
        <TabList>
          <Tab 
            active={activeTab === 'collaborators'} 
            onClick={() => setActiveTab('collaborators')}
          >
            Collaborators
          </Tab>
          <Tab 
            active={activeTab === 'activity'} 
            onClick={() => setActiveTab('activity')}
          >
            Activity
          </Tab>
          <Tab 
            active={activeTab === 'chat'} 
            onClick={() => setActiveTab('chat')}
          >
            Chat
          </Tab>
        </TabList>
      </TabContainer>

      {activeTab === 'collaborators' && (
        <CollaboratorsList>
          {collaborators.map(collaborator => (
            <CollaboratorCard key={collaborator.id}>
              <CollaboratorInfo>
                <Avatar>{collaborator.avatar}</Avatar>
                <CollaboratorDetails>
                  <CollaboratorName>{collaborator.name}</CollaboratorName>
                  <CollaboratorRole>{collaborator.role}</CollaboratorRole>
                </CollaboratorDetails>
              </CollaboratorInfo>
              <StatusIndicator status={collaborator.status}>
                <StatusDot status={collaborator.status} />
                {getStatusText(collaborator.status)}
              </StatusIndicator>
            </CollaboratorCard>
          ))}
        </CollaboratorsList>
      )}

      {activeTab === 'activity' && (
        <ActivityFeed>
          {activities.map(activity => (
            <ActivityItem key={activity.id}>
              <ActivityIcon>
                <activity.icon size={16} />
              </ActivityIcon>
              <ActivityContent>
                <ActivityText>
                  <strong>{activity.user}</strong> {activity.action}
                </ActivityText>
                <ActivityTime>{activity.time}</ActivityTime>
              </ActivityContent>
            </ActivityItem>
          ))}
        </ActivityFeed>
      )}

      {activeTab === 'chat' && (
        <ChatContainer>
          <ChatMessages>
            {chatMessages.map(msg => (
              <ChatMessage key={msg.id}>
                <MessageAvatar>{msg.avatar}</MessageAvatar>
                <MessageContent>
                  <MessageHeader>
                    <MessageAuthor>{msg.author}</MessageAuthor>
                    <MessageTime>{msg.time}</MessageTime>
                  </MessageHeader>
                  <MessageText>{msg.text}</MessageText>
                </MessageContent>
              </ChatMessage>
            ))}
          </ChatMessages>
          
          <ChatInput>
            <MessageInput
              type="text"
              placeholder="Type a message..."
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              onKeyPress={(e) => e.key === 'Enter' && handleSendMessage()}
            />
            <SendButton 
              onClick={handleSendMessage}
              disabled={!message.trim()}
            >
              <Send size={16} />
            </SendButton>
          </ChatInput>
        </ChatContainer>
      )}
    </Container>
  );
};

export default CollaborationPanel;
