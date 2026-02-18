import React from 'react';
import { Link } from 'react-router-dom';
import styled from 'styled-components';
import { Home, Search, ArrowLeft, AlertCircle } from 'lucide-react';

const Container = styled.div`
  max-width: 800px;
  margin: 0 auto;
  padding: ${props => props.theme.spacing.xxl};
  text-align: center;
  min-height: 60vh;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
`;

const ErrorCode = styled.div`
  font-size: 8rem;
  font-weight: 900;
  color: ${props => props.theme.colors.primary};
  line-height: 1;
  margin-bottom: ${props => props.theme.spacing.lg};
  opacity: 0.1;
`;

const IconContainer = styled.div`
  width: 5rem;
  height: 5rem;
  border-radius: 50%;
  background: ${props => props.theme.colors.error}20;
  color: ${props => props.theme.colors.error};
  display: flex;
  align-items: center;
  justify-content: center;
  margin: 0 auto ${props => props.theme.spacing.xl};
`;

const Title = styled.h1`
  font-size: 2rem;
  font-weight: 700;
  color: ${props => props.theme.colors.text};
  margin-bottom: ${props => props.theme.spacing.md};
`;

const Message = styled.p`
  font-size: 1.1rem;
  color: ${props => props.theme.colors.textSecondary};
  line-height: 1.6;
  margin-bottom: ${props => props.theme.spacing.xl};
`;

const Actions = styled.div`
  display: flex;
  gap: ${props => props.theme.spacing.md};
  justify-content: center;
  flex-wrap: wrap;
`;

const Button = styled(Link)`
  display: inline-flex;
  align-items: center;
  gap: ${props => props.theme.spacing.sm};
  padding: ${props => props.theme.spacing.md} ${props => props.theme.spacing.xl};
  background: ${props => props.primary ? props.theme.colors.primary : props.theme.colors.surface};
  color: ${props => props.primary ? 'white' : props.theme.colors.text};
  border: ${props => props.primary ? 'none' : `2px solid ${props.theme.colors.border}`};
  border-radius: 0.5rem;
  font-weight: 600;
  text-decoration: none;
  transition: all 0.2s ease;

  &:hover {
    background: ${props => props.primary ? props.theme.colors.primaryHover : props.theme.colors.primary};
    color: white;
    transform: translateY(-2px);
    box-shadow: 0 4px 12px rgba(0, 0, 0, 0.1);
  }
`;

const Suggestions = styled.div`
  margin-top: ${props => props.theme.spacing.xxl};
  padding: ${props => props.theme.spacing.xl};
  background: ${props => props.theme.colors.surface};
  border-radius: 0.75rem;
  text-align: left;
`;

const SuggestionsTitle = styled.h3`
  font-size: 1.1rem;
  font-weight: 600;
  color: ${props => props.theme.colors.text};
  margin-bottom: ${props => props.theme.spacing.md};
`;

const SuggestionsList = styled.ul`
  list-style: none;
  padding: 0;
  margin: 0;
`;

const SuggestionItem = styled.li`
  padding: ${props => props.theme.spacing.sm} 0;
  color: ${props => props.theme.colors.textSecondary};

  a {
    color: ${props => props.theme.colors.primary};
    text-decoration: none;
    font-weight: 500;

    &:hover {
      text-decoration: underline;
    }
  }
`;

function NotFound() {
  return (
    <Container>
      <ErrorCode>404</ErrorCode>
      <IconContainer>
        <AlertCircle size={48} />
      </IconContainer>
      <Title>Page Not Found</Title>
      <Message>
        The page you're looking for doesn't exist or may have been moved. 
        Let's get you back on track.
      </Message>

      <Actions>
        <Button to="/" primary>
          <Home size={18} />
          Go Home
        </Button>
        <Button to="/search">
          <Search size={18} />
          Search Defence Matrix
        </Button>
        <Button to="/papers">
          <ArrowLeft size={18} />
          Browse Papers
        </Button>
      </Actions>

      <Suggestions>
        <SuggestionsTitle>Popular Pages</SuggestionsTitle>
        <SuggestionsList>
          <SuggestionItem>
            <Link to="/">Home</Link> - Get started with VDDM Platform
          </SuggestionItem>
          <SuggestionItem>
            <Link to="/search">Search</Link> - Find relevant defence responses
          </SuggestionItem>
          <SuggestionItem>
            <Link to="/papers">Papers</Link> - Browse research papers
          </SuggestionItem>
          <SuggestionItem>
            <Link to="/about">About</Link> - Learn more about VDDM methodology
          </SuggestionItem>
        </SuggestionsList>
      </Suggestions>
    </Container>
  );
}

export default NotFound;

