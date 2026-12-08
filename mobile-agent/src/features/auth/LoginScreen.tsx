
import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native';

import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';

import { useAuth } from '../../auth/AuthContext';

type LoginScreenProps = {
  offlineWarning?: string | null;
};

export default function LoginScreen({ offlineWarning }: LoginScreenProps) {
  const { signIn } = useAuth();
  const { width, height } = useWindowDimensions();

  const [identifiant, setIdentifiant] = useState('');
  const [motDePasse, setMotDePasse] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [focusedField, setFocusedField] = useState<
    'identifiant' | 'password' | null
  >(null);

  const entrance = useRef(new Animated.Value(0)).current;
  const logoScale = useRef(new Animated.Value(0.85)).current;

  const isWide = width >= 700;
  const compactHeight = height < 720;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(entrance, {
        toValue: 1,
        duration: 650,
        useNativeDriver: true,
      }),
      Animated.spring(logoScale, {
        toValue: 1,
        friction: 6,
        tension: 45,
        useNativeDriver: true,
      }),
    ]).start();
  }, [entrance, logoScale]);

  const submit = async () => {
    if (loading) return;

    setError('');

    if (!identifiant.trim() || !motDePasse) {
      setError(
        'Veuillez renseigner votre identifiant et votre mot de passe.',
      );
      return;
    }

    setLoading(true);

    try {
      // Conservation de l'authentification existante.
      await signIn(identifiant.trim(), motDePasse);
    } catch (caughtError: unknown) {
      setError(
        caughtError instanceof Error
          ? caughtError.message
          : 'Connexion impossible. Vérifiez vos identifiants et réessayez.',
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={styles.screen}>
      {/* Barre de statut Expo : texte et icônes en blanc */}
      <StatusBar style="light" />

      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={[
            styles.scroll,
            isWide && styles.scrollWide,
          ]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {/* HEADER ET IDENTITÉ JIRAMA */}
          <View
            style={[
              styles.header,
              isWide && styles.headerWide,
              compactHeight && styles.headerCompact,
            ]}
          >
            <View style={styles.circleOne} />
            <View style={styles.circleTwo} />

            <Animated.View
              style={[
                styles.brandContainer,
                { transform: [{ scale: logoScale }] },
              ]}
            >
              <View style={styles.logoFrame}>
                <Image
                  source={require('../../../assets/jirama-logo.png')}
                  style={styles.logo}
                  resizeMode="contain"
                />
              </View>

              <View>
                <Text style={styles.brandTitle}>JIRAMA</Text>
                <Text style={styles.brandSubtitle}>
                  JIRO SY RANO MALAGASY
                </Text>
              </View>
            </Animated.View>

            <Animated.View
              style={[
                styles.headerContent,
                {
                  opacity: entrance,
                  transform: [
                    {
                      translateY: entrance.interpolate({
                        inputRange: [0, 1],
                        outputRange: [18, 0],
                      }),
                    },
                  ],
                },
              ]}
            >
              <View style={styles.badge}>
                <View style={styles.onlineDot} />
                <Text style={styles.badgeText}>ESPACE AGENT</Text>
              </View>

              <Text style={styles.headerTitle}>
                Votre travail{'\n'}
                <Text style={styles.headerHighlight}>
                  sur le terrain.
                </Text>
              </Text>

              <Text style={styles.headerDescription}>
                Retrouvez vos missions, effectuez les relevés
                et transmettez vos données en toute simplicité.
              </Text>

              <View style={styles.features}>
                <View style={styles.featureItem}>
                  <Ionicons
                    name="speedometer-outline"
                    size={17}
                    color="#8BE2F0"
                  />
                  <Text style={styles.featureText}>Relevés</Text>
                </View>

                <View style={styles.featureItem}>
                  <Ionicons
                    name="clipboard-outline"
                    size={17}
                    color="#8BE2F0"
                  />
                  <Text style={styles.featureText}>Missions</Text>
                </View>

                <View style={styles.featureItem}>
                  <Ionicons
                    name="shield-checkmark-outline"
                    size={17}
                    color="#8BE2F0"
                  />
                  <Text style={styles.featureText}>Contrôles</Text>
                </View>
              </View>
            </Animated.View>
          </View>

          {/* FORMULAIRE DE CONNEXION */}
          <Animated.View
            style={[
              styles.formCard,
              isWide && styles.formCardWide,
              {
                opacity: entrance,
                transform: [
                  {
                    translateY: entrance.interpolate({
                      inputRange: [0, 1],
                      outputRange: [30, 0],
                    }),
                  },
                ],
              },
            ]}
          >
            <View style={styles.formTop}>
              <View>
                <Text style={styles.formEyebrow}>BIENVENUE</Text>
                <Text style={styles.formTitle}>Connexion</Text>
                <Text style={styles.formSubtitle}>
                  Connectez-vous à votre espace Agent.
                </Text>
              </View>

              <View style={styles.formIcon}>
                <Ionicons
                  name="person-circle-outline"
                  size={31}
                  color="#087CA8"
                />
              </View>
            </View>

            {/* AVERTISSEMENT SERVEUR */}
            {!!offlineWarning && (
              <View style={styles.warningBox}>
                <Ionicons
                  name="cloud-offline-outline"
                  size={20}
                  color="#A76512"
                />

                <View style={styles.messageContent}>
                  <Text style={styles.warningTitle}>
                    Serveur momentanément inaccessible
                  </Text>
                  <Text style={styles.warningText}>
                    {offlineWarning}
                  </Text>
                </View>
              </View>
            )}

            {/* IDENTIFIANT */}
            <Text style={styles.label}>
              Identifiant ou adresse e-mail
            </Text>

            <View
              style={[
                styles.inputContainer,
                focusedField === 'identifiant' && styles.inputFocused,
              ]}
            >
              <Ionicons
                name="person-outline"
                size={20}
                color={
                  focusedField === 'identifiant' ? '#087CA8' : '#8A9AA8'
                }
              />

              <TextInput
                value={identifiant}
                onChangeText={(value) => {
                  setIdentifiant(value);
                  setError('');
                }}
                onFocus={() => setFocusedField('identifiant')}
                onBlur={() => setFocusedField(null)}
                placeholder="Votre identifiant Agent"
                placeholderTextColor="#9BAAB6"
                autoCapitalize="none"
                autoCorrect={false}
                autoComplete="username"
                textContentType="username"
                returnKeyType="next"
                editable={!loading}
                style={styles.input}
                accessibilityLabel="Identifiant Agent"
              />
            </View>

            {/* MOT DE PASSE */}
            <Text style={styles.label}>Mot de passe</Text>

            <View
              style={[
                styles.inputContainer,
                focusedField === 'password' && styles.inputFocused,
              ]}
            >
              <Ionicons
                name="lock-closed-outline"
                size={19}
                color={
                  focusedField === 'password' ? '#087CA8' : '#8A9AA8'
                }
              />

              <TextInput
                value={motDePasse}
                onChangeText={(value) => {
                  setMotDePasse(value);
                  setError('');
                }}
                onFocus={() => setFocusedField('password')}
                onBlur={() => setFocusedField(null)}
                placeholder="Votre mot de passe"
                placeholderTextColor="#9BAAB6"
                secureTextEntry={!showPassword}
                autoCapitalize="none"
                autoCorrect={false}
                autoComplete="current-password"
                textContentType="password"
                returnKeyType="go"
                onSubmitEditing={submit}
                editable={!loading}
                style={styles.input}
                accessibilityLabel="Mot de passe"
              />

              <Pressable
                onPress={() => setShowPassword((visible) => !visible)}
                disabled={loading}
                style={styles.eyeButton}
                accessibilityRole="button"
                accessibilityLabel={
                  showPassword
                    ? 'Masquer le mot de passe'
                    : 'Afficher le mot de passe'
                }
              >
                <Ionicons
                  name={
                    showPassword ? 'eye-off-outline' : 'eye-outline'
                  }
                  size={21}
                  color="#718595"
                />
              </Pressable>
            </View>

            {/* MESSAGE D'ERREUR */}
            {!!error && (
              <View style={styles.errorBox} accessibilityRole="alert">
                <Ionicons
                  name="alert-circle-outline"
                  size={20}
                  color="#C33E4B"
                />

                <View style={styles.messageContent}>
                  <Text style={styles.errorTitle}>
                    Connexion impossible
                  </Text>
                  <Text style={styles.errorText}>{error}</Text>
                </View>
              </View>
            )}

            {/* BOUTON DE CONNEXION */}
            <Pressable
              onPress={submit}
              disabled={loading}
              style={({ pressed }) => [
                styles.submitButton,
                pressed && !loading && styles.submitPressed,
                loading && styles.submitDisabled,
              ]}
              accessibilityRole="button"
              accessibilityLabel="Se connecter"
            >
              {loading ? (
                <View style={styles.loadingRow}>
                  <ActivityIndicator color="#FFFFFF" size="small" />
                  <Text style={styles.submitText}>
                    Connexion en cours...
                  </Text>
                </View>
              ) : (
                <View style={styles.loadingRow}>
                  <Text style={styles.submitText}>Se connecter</Text>
                  <Ionicons
                    name="arrow-forward"
                    size={20}
                    color="#FFFFFF"
                  />
                </View>
              )}
            </Pressable>

            {/* SÉCURITÉ */}
            <View style={styles.securityContainer}>
              <Ionicons
                name="shield-checkmark-outline"
                size={17}
                color="#159B78"
              />
              <Text style={styles.securityText}>
                Connexion sécurisée · Session Agent
              </Text>
            </View>
          </Animated.View>

          {/* FOOTER */}
          <View style={styles.footer}>
            <Text style={styles.footerBrand}>
              JIRAMA · Jiro sy Rano Malagasy
            </Text>

            <Text style={styles.footerText}>
              Espace professionnel réservé aux agents autorisés.
            </Text>

            <Text style={styles.footerVersion}>
              APPLICATION MOBILE AGENT
            </Text>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },

  screen: {
    flex: 1,
    backgroundColor: '#F2F6FA',
  },

  scroll: {
    flexGrow: 1,
    paddingBottom: 20,
  },

  scrollWide: {
    alignItems: 'center',
    paddingTop: 35,
  },

  /* HEADER */

  header: {
    backgroundColor: '#06243B',
    minHeight: 285,
    paddingHorizontal: 25,
    paddingTop: 30,
    paddingBottom: 65,
    overflow: 'hidden',
  },

  headerCompact: {
    paddingTop: 22,
    paddingBottom: 55,
  },

  headerWide: {
    width: '100%',
    maxWidth: 1100,
    borderRadius: 22,
    paddingHorizontal: 45,
  },

  circleOne: {
    position: 'absolute',
    width: 260,
    height: 260,
    borderRadius: 130,
    borderWidth: 1,
    borderColor: 'rgba(130,220,240,0.13)',
    right: -110,
    top: -120,
  },

  circleTwo: {
    position: 'absolute',
    width: 190,
    height: 190,
    borderRadius: 95,
    borderWidth: 1,
    borderColor: 'rgba(130,220,240,0.12)',
    right: -65,
    bottom: -115,
  },

  brandContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },

  logoFrame: {
    width: 53,
    height: 53,
    borderRadius: 15,
    backgroundColor: '#FFFFFF',
    padding: 5,
    justifyContent: 'center',
    alignItems: 'center',
  },

  logo: {
    width: 43,
    height: 43,
  },

  brandTitle: {
    color: '#FFFFFF',
    fontSize: 23,
    fontWeight: '900',
    letterSpacing: 1.5,
  },

  brandSubtitle: {
    color: '#A9D3E4',
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 1.1,
    marginTop: 2,
  },

  headerContent: {
    marginTop: 30,
  },

  badge: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(69,191,188,0.13)',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'rgba(120,220,220,0.25)',
  },

  onlineDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: '#48D5A3',
    marginRight: 7,
  },

  badgeText: {
    color: '#BCECF0',
    fontSize: 9,
    fontWeight: '900',
    letterSpacing: 1.4,
  },

  headerTitle: {
    color: '#FFFFFF',
    fontSize: 30,
    lineHeight: 37,
    fontWeight: '900',
    marginTop: 17,
  },

  headerHighlight: {
    color: '#66D1E3',
  },

  headerDescription: {
    color: '#C6D9E5',
    fontSize: 12,
    lineHeight: 19,
    marginTop: 9,
    maxWidth: 390,
  },

  features: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 17,
    marginTop: 20,
  },

  featureItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },

  featureText: {
    color: '#E1F0F5',
    fontSize: 11,
    fontWeight: '700',
  },

  /* FORMULAIRE */

  formCard: {
    backgroundColor: '#FFFFFF',
    marginHorizontal: 17,
    marginTop: -39,
    paddingHorizontal: 21,
    paddingVertical: 24,
    borderRadius: 23,
    borderWidth: 1,
    borderColor: '#E7EDF2',
    shadowColor: '#001D33',
    shadowOpacity: 0.12,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 8 },
    elevation: 7,
  },

  formCardWide: {
    width: '90%',
    maxWidth: 480,
    marginTop: 25,
    padding: 32,
  },

  formTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 25,
  },

  formEyebrow: {
    color: '#087CA8',
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 1.7,
  },

  formTitle: {
    color: '#102F45',
    fontSize: 27,
    fontWeight: '900',
    marginTop: 5,
  },

  formSubtitle: {
    color: '#8293A1',
    fontSize: 12,
    marginTop: 5,
  },

  formIcon: {
    width: 52,
    height: 52,
    borderRadius: 16,
    backgroundColor: '#E9F5FA',
    justifyContent: 'center',
    alignItems: 'center',
  },

  label: {
    color: '#233E51',
    fontSize: 12,
    fontWeight: '800',
    marginBottom: 8,
    marginTop: 17,
  },

  inputContainer: {
    minHeight: 55,
    borderRadius: 13,
    borderWidth: 1,
    borderColor: '#DFE7ED',
    backgroundColor: '#F8FAFC',
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
  },

  inputFocused: {
    borderColor: '#087CA8',
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
  },

  input: {
    flex: 1,
    color: '#17364B',
    fontSize: 13,
    paddingVertical: 13,
  },

  eyeButton: {
    padding: 7,
  },

  /* MESSAGES */

  warningBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    padding: 12,
    borderRadius: 12,
    backgroundColor: '#FFF8E9',
    borderWidth: 1,
    borderColor: '#F1DFB8',
    marginBottom: 10,
  },

  messageContent: {
    flex: 1,
  },

  warningTitle: {
    color: '#986017',
    fontSize: 11,
    fontWeight: '900',
  },

  warningText: {
    color: '#72552D',
    fontSize: 11,
    lineHeight: 17,
    marginTop: 4,
  },

  errorBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 9,
    backgroundColor: '#FFF0F1',
    borderWidth: 1,
    borderColor: '#F2C7CC',
    padding: 12,
    borderRadius: 12,
    marginTop: 15,
  },

  errorTitle: {
    color: '#B52F3C',
    fontWeight: '900',
    fontSize: 11,
  },

  errorText: {
    color: '#873A42',
    fontSize: 11,
    lineHeight: 17,
    marginTop: 3,
  },

  /* BOUTON */

  submitButton: {
    minHeight: 55,
    borderRadius: 14,
    marginTop: 24,
    backgroundColor: '#087CA8',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#087CA8',
    shadowOpacity: 0.22,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 5 },
    elevation: 4,
  },

  submitPressed: {
    opacity: 0.85,
    transform: [{ scale: 0.985 }],
  },

  submitDisabled: {
    opacity: 0.65,
  },

  loadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
  },

  submitText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '900',
    letterSpacing: 0.3,
  },

  securityContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    marginTop: 20,
  },

  securityText: {
    color: '#8293A1',
    fontSize: 10,
    fontWeight: '700',
  },

  /* FOOTER */

  footer: {
    alignItems: 'center',
    paddingHorizontal: 18,
    paddingTop: 24,
    paddingBottom: 12,
  },

  footerBrand: {
    color: '#28465B',
    fontSize: 11,
    fontWeight: '900',
  },

  footerText: {
    color: '#8798A5',
    fontSize: 9,
    textAlign: 'center',
    marginTop: 5,
  },

  footerVersion: {
    color: '#9AABB6',
    fontSize: 8,
    fontWeight: '800',
    letterSpacing: 1.2,
    marginTop: 9,
  },
});
