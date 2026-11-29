import { createContext, useState, useContext, useEffect, useCallback } from 'react';
import apiClient from '../api/axios';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
    const [token, setToken] = useState(localStorage.getItem('token'));
    const [user, setUser] = useState(() => {
        try {
            return JSON.parse(localStorage.getItem('user'));
        } catch {
            return null;
        }
    });

    useEffect(() => {
        if (token) {
            localStorage.setItem('token', token);
        } else {
            localStorage.removeItem('token');
            localStorage.removeItem('user');
        }
    }, [token]);

    const fetchUser = useCallback(async () => {
        if (!token) return;
        try {
            const res = await apiClient.get('/users/me');
            setUser(res.data);
            localStorage.setItem('user', JSON.stringify(res.data));
        } catch {
            setToken(null);
            setUser(null);
        }
    }, [token]);

    useEffect(() => {
        if (token) fetchUser();
    }, [token, fetchUser]);

    const login = (newToken, userInfo) => {
        setToken(newToken);
        setUser(userInfo);
        localStorage.setItem('user', JSON.stringify(userInfo));
    };

    const logout = () => {
        setToken(null);
        setUser(null);
    };

    const updateUser = (updates) => {
        setUser(prev => {
            const next = { ...prev, ...updates };
            localStorage.setItem('user', JSON.stringify(next));
            return next;
        });
    };

    const value = { token, user, login, logout, updateUser };

    return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
    return useContext(AuthContext);
}
