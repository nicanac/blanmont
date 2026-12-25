'use client';

import { loginWithStatusAction, logoutAction, getCurrentSessionUserAction } from '../actions';
import type { LoginFailureReason } from '../lib/auth/login-messages';
import React, { createContext, useContext, useState, ReactNode } from 'react';
import { checkIsAdmin } from '../utils/auth';
import { User } from '../types';
import { avatarUrlOrDefault } from '../lib/avatar';
import { clearCachedPass } from '../lib/member-pass-cache';
import { practiceRun } from '../lib/practice-club/tab';

// Before the first request of the page: a tab that shows the invented club of a practice says so each time (docs/brevet.md).
practiceRun();

/** Result of a login attempt: why it failed, so the page can show the right help. */
export type LoginResult = { ok: true } | { ok: false; reason: LoginFailureReason };

export interface AuthContextType {
    user: User | null;
    login: (email: string, password: string) => Promise<boolean>;
    loginWithReason: (email: string, password: string) => Promise<LoginResult>;
    logout: () => Promise<void>;
    updateUser: (updates: Partial<User>) => void;
    isAuthenticated: boolean;
    isAdmin: boolean;
    isLoading: boolean;
}

/** Exported for the practice of « Le Brevet », which signs a pretend member in for its own screens only. */
export const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
    const [user, setUser] = useState<User | null>(null);
    const [isLoading, setIsLoading] = useState<boolean>(true);

    // Initialize session from server HttpOnly cookie strictly
    React.useEffect(() => {
        let isMounted = true;

        async function initSession() {
            try {
                const sessionUser = await getCurrentSessionUserAction();
                if (sessionUser && isMounted) {
                    const authenticatedUser: User = {
                        id: sessionUser.id,
                        username: sessionUser.email || sessionUser.name,
                        name: sessionUser.name,
                        avatarUrl: avatarUrlOrDefault(sessionUser.photoUrl),
                        email: sessionUser.email || undefined,
                        role: sessionUser.role,
                        isAdmin: sessionUser.isAdmin,
                    };
                    setUser(authenticatedUser);
                }
            } catch (e) {
                console.warn('Could not verify server session cookie:', e);
            } finally {
                if (isMounted) {
                    setIsLoading(false);
                }
            }
        }

        initSession();

        return () => {
            isMounted = false;
        };
    }, []);

    const loginWithReason = async (email: string, password: string): Promise<LoginResult> => {
        try {
            const outcome = await loginWithStatusAction(email, password);
            if (!outcome.ok) return { ok: false, reason: outcome.reason };
            const member = outcome.member;
            const newUser: User = {
                id: member.id,
                username: member.email || member.name, // Fallback to name if email missing
                name: member.name,
                avatarUrl: avatarUrlOrDefault(member.photoUrl),
                email: member.email,
                phone: member.phone,
                role: member.role
            };
            // The admin flag is decided server-side (roles + ADMIN_EMAILS env), read it back.
            try {
                const sessionUser = await getCurrentSessionUserAction();
                newUser.isAdmin = sessionUser?.isAdmin ?? false;
            } catch {
                newUser.isAdmin = false;
            }
            setUser(newUser);
            return { ok: true };
        } catch (err) {
            console.error('Login failed', err);
            return { ok: false, reason: 'unavailable' };
        }
    };

    const login = async (email: string, password: string): Promise<boolean> => {
        return (await loginWithReason(email, password)).ok;
    };

    const logout = async () => {
        try {
            await logoutAction();
        } catch (err) {
            console.error('Logout error on server:', err);
        } finally {
            // The pass cache (pointage signature, licence, phone) must not outlive the session on a shared phone.
            clearCachedPass();
            setUser(null);
        }
    };

    const updateUser = (updates: Partial<User>) => {
        setUser((prev) => {
            if (!prev) return null;
            const updated = { ...prev, ...updates };
            return updated;
        });
    };

    const isAdmin = checkIsAdmin(user);

    return (
        <AuthContext.Provider value={{
            user,
            login,
            loginWithReason,
            logout,
            updateUser,
            isAuthenticated: !!user,
            isAdmin,
            isLoading
        }}>
            {children}
        </AuthContext.Provider>
    );
}

export function useAuth() {
    const context = useContext(AuthContext);
    if (context === undefined) {
        throw new Error('useAuth must be used within an AuthProvider');
    }
    return context;
}

export function useAuthOptional(): AuthContextType | null {
    const context = useContext(AuthContext);
    return context ?? null;
}
