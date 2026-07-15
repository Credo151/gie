// Service d'authentification pour préparer les appels API

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:3000/api';

// Identifiants par défaut pour le développement
const DEFAULT_CREDENTIALS = {
  username: 'admin',
  password: 'admin123',
  email: 'admin@gie-platform.com'
};

/**
 * Service d'authentification
 */
class AuthService {
  /**
   * Connexion avec nom d'utilisateur et mot de passe
   * @param {string} username - Nom d'utilisateur
   * @param {string} password - Mot de passe
   * @returns {Promise<Object>} Réponse de l'API avec token et données utilisateur
   */
  async login(username, password) {
    // Vérification des identifiants par défaut
    if (username === DEFAULT_CREDENTIALS.username && password === DEFAULT_CREDENTIALS.password) {
      console.log('✅ Connexion avec les identifiants par défaut');
      
      const mockUser = {
        id: '1',
        username: 'admin',
        email: DEFAULT_CREDENTIALS.email,
        role: 'admin',
        fullName: 'Administrateur'
      };

      const mockToken = 'dev-token-' + Date.now();

      localStorage.setItem('authToken', mockToken);
      localStorage.setItem('user', JSON.stringify(mockUser));

      return {
        token: mockToken,
        user: mockUser
      };
    }

    // Tentative de connexion avec le backend
    try {
      const response = await fetch(`${API_BASE_URL}/auth/login`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ username, password }),
      });

      if (!response.ok) {
        const error = await response.json().catch(() => ({ message: 'Erreur de connexion' }));
        throw new Error(error.message || 'Erreur de connexion');
      }

      const data = await response.json();
      
      // Stocker le token dans le localStorage
      if (data.token) {
        localStorage.setItem('authToken', data.token);
        localStorage.setItem('user', JSON.stringify(data.user));
      }

      return data;
    } catch (error) {
      console.error('Erreur lors de la connexion:', error);
      throw error;
    }
  }

  /**
   * Connexion avec email
   * @param {string} email - Adresse email
   * @returns {Promise<Object>} Réponse de l'API
   */
  async loginWithEmail(email) {
    // Vérification de l'email par défaut
    if (email === DEFAULT_CREDENTIALS.email) {
      console.log('✅ Connexion avec email par défaut');
      
      const mockUser = {
        id: '1',
        username: 'admin',
        email: DEFAULT_CREDENTIALS.email,
        role: 'admin',
        fullName: 'Administrateur'
      };

      const mockToken = 'dev-token-' + Date.now();

      localStorage.setItem('authToken', mockToken);
      localStorage.setItem('user', JSON.stringify(mockUser));

      return {
        message: 'Email par défaut accepté',
        token: mockToken,
        user: mockUser
      };
    }

    // Tentative de connexion avec le backend
    try {
      const response = await fetch(`${API_BASE_URL}/auth/login-email`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ email }),
      });

      if (!response.ok) {
        const error = await response.json().catch(() => ({ message: 'Erreur de connexion' }));
        throw new Error(error.message || 'Erreur de connexion');
      }

      const data = await response.json();
      
      // Stocker le token temporaire dans le localStorage
      if (data.tempToken) {
        localStorage.setItem('tempToken', data.tempToken);
      }

      return data;
    } catch (error) {
      console.error('Erreur lors de la connexion avec email:', error);
      throw error;
    }
  }

  /**
   * Déconnexion
   */
  logout() {
    localStorage.removeItem('authToken');
    localStorage.removeItem('user');
    localStorage.removeItem('tempToken');
  }

  /**
   * Vérifier si l'utilisateur est connecté
   * @returns {boolean}
   */
  isAuthenticated() {
    return !!localStorage.getItem('authToken');
  }

  /**
   * Obtenir le token d'authentification
   * @returns {string|null}
   */
  getToken() {
    return localStorage.getItem('authToken');
  }

  /**
   * Obtenir les données de l'utilisateur connecté
   * @returns {Object|null}
   */
  getUser() {
    const user = localStorage.getItem('user');
    return user ? JSON.parse(user) : null;
  }
}

export default new AuthService();

