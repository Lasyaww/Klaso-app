import axios from 'axios';
import AsyncStorage from '@react-native-async-storage/async-storage';

// Read from Expo environment variables. Create a .env file in the mobile directory to set this.
// Example: EXPO_PUBLIC_API_URL=http://192.168.1.100:8000
const BACKEND_URL = process.env.EXPO_PUBLIC_API_URL || 'http://10.0.2.2:8000'; // Default to Android emulator

const api = axios.create({
  baseURL: `${BACKEND_URL}/api`,
  headers: {
    'Content-Type': 'application/json'
  }
});

// Request interceptor: attach token
api.interceptors.request.use(
  async (config) => {
    try {
      const token = await AsyncStorage.getItem('klaso_token');
      if (token) {
        config.headers.Authorization = `Bearer ${token}`;
      }
    } catch (e) {
      console.error('Error reading token from AsyncStorage', e);
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// Response interceptor
api.interceptors.response.use(
  (response) => response.data,
  (error) => {
    let message = 'Something went wrong. Please try again.';
    
    if (error.message === 'Network Error') {
      message = 'Network Error: Cannot reach the backend. Please check your connection or update your EXPO_PUBLIC_API_URL in .env';
    } else if (error.response?.data?.detail) {
      message = error.response.data.detail;
    }
    
    return Promise.reject(new Error(message));
  }
);

export default api;
