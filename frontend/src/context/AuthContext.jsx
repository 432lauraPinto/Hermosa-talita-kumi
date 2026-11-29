import React, { createContext, useContext, useEffect, useState } from 'react';
import {
  onAuthStateChanged,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  sendEmailVerification,
  updateProfile,
  deleteUser,
  signOut,
} from 'firebase/auth';
import { doc, getDoc, onSnapshot, updateDoc, serverTimestamp } from 'firebase/firestore';
import { auth, db, callFn } from '../firebase';
import { obtenerAuthTimeActual } from '../services/mfaAdapter';
import {
  validarFechaNacimiento,
  validarNombreCompleto,
  validarTelefonoBolivia,
} from '../utils/validators';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [firebaseUser, setFirebaseUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [authTime, setAuthTime] = useState(null);
  const [mfaConfig, setMfaConfig] = useState(null);
  const [mfaSession, setMfaSession] = useState(null);
  const [loading, setLoading] = useState(true);
  const [authNotice, setAuthNotice] = useState('');

  useEffect(() => {
    let unsubProfile = null;
    let unsubMfaConfig = null;
    let unsubMfaSession = null;
    let cancelled = false;

    const cleanupListeners = () => {
      if (unsubProfile) {
        unsubProfile();
        unsubProfile = null;
      }
      if (unsubMfaConfig) {
        unsubMfaConfig();
        unsubMfaConfig = null;
      }
      if (unsubMfaSession) {
        unsubMfaSession();
        unsubMfaSession = null;
      }
    };

    const unsubAuth = onAuthStateChanged(auth, async (fbUser) => {
      cleanupListeners();
      setFirebaseUser(fbUser);

      if (!fbUser) {
        setProfile(null);
        setAuthTime(null);
        setMfaConfig(null);
        setMfaSession(null);
        setLoading(false);
        return;
      }

      setLoading(true);
      const flags = { profile: false, cfg: false, sess: false, token: false };
      const checkDone = () => {
        if (!cancelled && flags.profile && flags.cfg && flags.sess && flags.token) {
          setLoading(false);
        }
      };

      obtenerAuthTimeActual(fbUser)
        .then((t) => {
          if (!cancelled) setAuthTime(t);
        })
        .catch(() => {
          if (!cancelled) setAuthTime(null);
        })
        .finally(() => {
          flags.token = true;
          checkDone();
        });

      const userRef = doc(db, 'users', fbUser.uid);
      unsubProfile = onSnapshot(
        userRef,
        async (snap) => {
          if (snap.exists()) {
            const data = snap.data();
            if (data.activo === false) {
              setAuthNotice('Tu cuenta se encuentra desactivada. Contacta al administrador.');
              setProfile(null);
              setLoading(false);
              await signOut(auth);
              return;
            }
            setProfile({ uid: snap.id, ...data });
          } else {
            setProfile(null);
          }
          flags.profile = true;
          checkDone();
        },
        (err) => {
          console.warn('[AuthContext] Error leyendo perfil:', err.message);
          setProfile(null);
          flags.profile = true;
          checkDone();
        }
      );

      unsubMfaConfig = onSnapshot(
        doc(db, 'mfa_config', fbUser.uid),
        (snap) => {
          setMfaConfig(snap.exists() ? snap.data() : null);
          flags.cfg = true;
          checkDone();
        },
        (err) => {
          console.warn('[AuthContext] Error leyendo mfa_config:', err.message);
          setMfaConfig(null);
          flags.cfg = true;
          checkDone();
        }
      );

      unsubMfaSession = onSnapshot(
        doc(db, 'mfa_sessions', fbUser.uid),
        (snap) => {
          setMfaSession(snap.exists() ? snap.data() : null);
          flags.sess = true;
          checkDone();
        },
        (err) => {
          console.warn('[AuthContext] Error leyendo mfa_sessions:', err.message);
          setMfaSession(null);
          flags.sess = true;
          checkDone();
        }
      );
    });

    return () => {
      cancelled = true;
      unsubAuth();
      cleanupListeners();
    };
  }, []);

  async function login(email, password) {
    setAuthNotice('');
    const cleanEmail = String(email || '').trim().toLowerCase();
    const rawPassword = String(password || '');

    if (auth.currentUser) {
      await signOut(auth).catch(() => {});
    }

    let cred;
    try {
      cred = await signInWithEmailAndPassword(auth, cleanEmail, rawPassword);
    } catch (err) {
      const trimmedPassword = rawPassword.trim();
      const isCredError =
        err?.code === 'auth/wrong-password' || err?.code === 'auth/invalid-credential';
      if (isCredError && trimmedPassword && trimmedPassword !== rawPassword) {
        cred = await signInWithEmailAndPassword(auth, cleanEmail, trimmedPassword);
      } else {
        console.warn('[AuthContext] Error de inicio de sesión:', err?.code, err?.message);
        throw err;
      }
    }

    const [snap, cfgSnap, sessSnap, tokenAuthTime] = await Promise.all([
      getDoc(doc(db, 'users', cred.user.uid)),
      getDoc(doc(db, 'mfa_config', cred.user.uid)).catch(() => null),
      getDoc(doc(db, 'mfa_sessions', cred.user.uid)).catch(() => null),
      obtenerAuthTimeActual(cred.user),
    ]);

    if (!snap.exists()) {
      await signOut(auth);
      throw new Error('Tu cuenta no tiene un perfil completo. Regístrate nuevamente o contacta al centro.');
    }

    const data = snap.data();
    if (data.activo === false) {
      await signOut(auth);
      const err = new Error('Tu cuenta se encuentra desactivada. Contacta al administrador.');
      err.code = 'auth/user-disabled';
      throw err;
    }

    const cfgData = cfgSnap && cfgSnap.exists() ? cfgSnap.data() : null;
    const sessData = sessSnap && sessSnap.exists() ? sessSnap.data() : null;
    const enabled = cfgData?.enabled === true;
    const verified = !enabled || (Boolean(tokenAuthTime) && Number(sessData?.verifiedAuthTime) === Number(tokenAuthTime));
    const requiereMfa = enabled && !verified;

    const perfilCompleto = { uid: snap.id, ...data };
    setFirebaseUser(cred.user);
    setProfile(perfilCompleto);
    setAuthTime(tokenAuthTime);
    setMfaConfig(cfgData);
    setMfaSession(sessData);
    setLoading(false);
    return { user: cred.user, profile: perfilCompleto, mfaPending: requiereMfa };
  }

  async function register({
    nombre,
    telefono,
    email,
    password,
    sucursalPreferida = null,
    aceptaWhatsapp = true,
    aceptaTerminos = false,
  }) {
    setAuthNotice('');
    const cred = await createUserWithEmailAndPassword(auth, email.trim().toLowerCase(), password);

    try {
      await updateProfile(cred.user, { displayName: nombre.trim() }).catch(() => {});
      const res = await callFn('crearPerfil', {
        nombre: nombre.trim(),
        telefono: telefono.trim(),
        sucursalPreferida: sucursalPreferida || null,
        aceptaWhatsapp: Boolean(aceptaWhatsapp),
        aceptaTerminos: Boolean(aceptaTerminos),
      });

      sendEmailVerification(cred.user).catch(() => {});
      return { user: cred.user, profile: res?.perfil || null };
    } catch (err) {
      await deleteUser(cred.user).catch(() => signOut(auth));
      throw err;
    }
  }

  async function resetPassword(email) {
    await sendPasswordResetEmail(auth, email.trim().toLowerCase());
  }

  async function resendVerificationEmail() {
    if (!auth.currentUser) throw new Error('Debes iniciar sesión primero.');
    await sendEmailVerification(auth.currentUser);
  }

  async function logout() {
    setAuthNotice('');
    await signOut(auth);
  }

  async function actualizarPerfilPropio({
    nombre,
    telefono,
    sucursalPreferida = null,
    aceptaWhatsapp = true,
    fechaNacimiento = null,
  }) {
    if (!firebaseUser) throw new Error('Debes iniciar sesión.');

    const checkNombre = validarNombreCompleto(nombre);
    if (!checkNombre.valido) throw new Error(checkNombre.motivo);

    const checkTel = validarTelefonoBolivia(telefono);
    if (!checkTel.valido) throw new Error(checkTel.motivo);

    const checkFecha = validarFechaNacimiento(fechaNacimiento);
    if (!checkFecha.valido) throw new Error(checkFecha.motivo);

    const userRef = doc(db, 'users', firebaseUser.uid);
    await updateDoc(userRef, {
      nombre: checkNombre.valor,
      telefono: checkTel.valor,
      sucursalPreferida: sucursalPreferida || null,
      aceptaWhatsapp: Boolean(aceptaWhatsapp),
      fechaNacimiento: checkFecha.valor,
      updatedAt: serverTimestamp(),
    });
  }

  const mfaEnabled = Boolean(mfaConfig?.enabled === true);
  const mfaVerified =
    !mfaEnabled || (Boolean(authTime) && Number(mfaSession?.verifiedAuthTime) === Number(authTime));
  const mfaPending = Boolean(firebaseUser && mfaEnabled && !mfaVerified);
  const mfaBackupRemaining = Array.isArray(mfaConfig?.backupCodesHash)
    ? mfaConfig.backupCodesHash.filter((b) => b && !b.used).length
    : 0;
  const mfaLockedUntil = mfaConfig?.lockedUntil || null;

  const user = firebaseUser
    ? {
        uid: firebaseUser.uid,
        email: firebaseUser.email,
        emailVerified: Boolean(firebaseUser.emailVerified),
        nombre: profile?.nombre || firebaseUser.displayName || firebaseUser.email,
        telefono: profile?.telefono || '',
        role: profile?.role || 'cliente',
        sucursales: Array.isArray(profile?.sucursales) ? profile.sucursales : [],
        sucursalPreferida: profile?.sucursalPreferida || null,
        aceptaWhatsapp: profile?.aceptaWhatsapp !== false,
        fechaNacimiento: profile?.fechaNacimiento || '',
        activo: profile?.activo !== false,
        mfaEnabled,
      }
    : null;

  return (
    <AuthContext.Provider
      value={{
        firebaseUser,
        user,
        profile,
        role: user?.role || null,
        isAdmin: user?.role === 'admin',
        isEncargado: user?.role === 'encargado',
        isStaff: user?.role === 'admin' || user?.role === 'encargado',
        isCliente: user?.role === 'cliente',
        authTime,
        mfaEnabled,
        mfaVerified,
        mfaPending,
        mfaBackupRemaining,
        mfaLockedUntil,
        loading,
        authNotice,
        clearAuthNotice: () => setAuthNotice(''),
        login,
        register,
        resetPassword,
        resendVerificationEmail,
        logout,
        actualizarPerfilPropio,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth debe usarse dentro de AuthProvider');
  return ctx;
}
