import { useState } from 'react';
import { Modal, Input, Button } from '../common';
import { getUserByCredentials, registerUser, isErrorResponse } from '../../services/api';
import { useUser } from '../../hooks/useUser';
import toast from 'react-hot-toast';

interface UserIdentificationProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

export const UserIdentification = ({ isOpen, onClose, onSuccess }: UserIdentificationProps) => {
  const { setUser } = useUser();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isNewUser, setIsNewUser] = useState(false);

  //validate email addresses
  const validateEmail = (email: string) => {
    const re = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    return re.test(email);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!name.trim() || !email.trim()) {
      toast.error('Please fill in all fields');
      return;
    }

    if (!validateEmail(email.trim())) {
      toast.error('Please enter a valid email address');
      return;
    }

    setIsLoading(true);

    try {
      if (isNewUser) {
        // Register new user
        const result = await registerUser({ name: name.trim(), email: email.trim() });
        
        if (isErrorResponse(result)) {
          toast.error(result.details || result.error);
          return;
        }
        
        setUser(result);
        toast.success('Account created successfully!');
        onSuccess();
        onClose();
      } else {
        // Try to find existing user
        const result = await getUserByCredentials(name.trim(), email.trim());
        
        if (isErrorResponse(result)) {
          // User not found, suggest registration
          toast.error('User not found. Please register.');
          setIsNewUser(true);
          return;
        }
        
        setUser(result);
        toast.success('User found!');
        onSuccess();
        onClose();
      }
    } catch (error) {
      toast.error('An error occurred. Please try again.');
      console.error('Error in user identification:', error);
    } finally {
      setIsLoading(false);
    }
  };

  // Additional helper functions could be added here
  const handleNameChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setName(e.target.value);
  };

  const handleEmailChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setEmail(e.target.value);
  };

  const handleToggleNewUser = () => {
    setIsNewUser(!isNewUser);
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose}>
      <form onSubmit={handleSubmit}>
        <Input
          label="Name"
          value={name}
          onChange={handleNameChange}
          placeholder="Enter your name"
          required
        />
        <Input
          label="Email"
          value={email}
          onChange={handleEmailChange}
          placeholder="Enter your email"
          type="email"
          required
        />
        <Button type="submit" disabled={isLoading}>
          {isLoading ? 'Processing...' : isNewUser ? 'Register' : 'Find User'}
        </Button>
        <Button type="button" onClick={handleToggleNewUser}>
          {isNewUser ? 'Switch to Find User' : 'Switch to Register'}
        </Button>
      </form>
    </Modal>
  );
};

// Made with Bob
