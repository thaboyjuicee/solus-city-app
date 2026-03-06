import React, { useState, useCallback, useEffect } from "react";
import {
  View,
  Text,
  Image,
  Pressable,
  StyleSheet,
  StatusBar,
  Alert,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withRepeat,
  withTiming,
} from "react-native-reanimated";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useNavigation } from "@react-navigation/native";
import { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { transact } from "@solana-mobile/mobile-wallet-adapter-protocol-web3js";
import { PublicKey } from "@solana/web3.js";
import bs58 from "bs58";
import { Swords, Dumbbell, Crosshair, Trophy } from "lucide-react-native";

import { api, TOKEN_KEY } from "../api/client";
import { RootStackParamList } from "../navigation/AppNavigator";
import LoadingSpinner from "../components/LoadingSpinner";
import RainOverlay from "../components/RainOverlay";
import NeonGlow from "../components/NeonGlow";

type Nav = NativeStackNavigationProp<RootStackParamList, "Login">;

/** Decode a base64-encoded address string to Uint8Array (no Buffer needed) */
function base64ToBytes(b64: string): Uint8Array {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export default function LoginScreen() {
  const navigation = useNavigation<Nav>();
  const [wallet, setWallet] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fogOpacity = useSharedValue(0.3);
  const fogShiftX = useSharedValue(-10);
  const bgScale = useSharedValue(1);
  const flashOpacity = useSharedValue(0);
  const cameraX = useSharedValue(0);
  const cameraY = useSharedValue(0);

  useEffect(() => {
    fogOpacity.value = withRepeat(withTiming(0.62, { duration: 4200 }), -1, true);
    fogShiftX.value = withRepeat(withTiming(10, { duration: 7000 }), -1, true);
    bgScale.value = withRepeat(withTiming(1.08, { duration: 13000 }), -1, true);
    cameraX.value = withRepeat(withTiming(1.8, { duration: 2800 }), -1, true);
    cameraY.value = withRepeat(withTiming(1.2, { duration: 3600 }), -1, true);
  }, [bgScale, cameraX, cameraY, fogOpacity, fogShiftX]);

  useEffect(() => {
    const timer = setInterval(() => {
      flashOpacity.value = withSequence(
        withTiming(0.38, { duration: 90 }),
        withTiming(0.05, { duration: 90 }),
        withTiming(0.24, { duration: 110 }),
        withTiming(0, { duration: 220 })
      );
    }, 5200);

    return () => clearInterval(timer);
  }, [flashOpacity]);

  const fogStyle = useAnimatedStyle(() => ({
    opacity: fogOpacity.value,
    transform: [{ translateX: fogShiftX.value }],
  }));

  const bgStyle = useAnimatedStyle(() => ({
    transform: [{ scale: bgScale.value }],
  }));

  const flashStyle = useAnimatedStyle(() => ({
    opacity: flashOpacity.value,
  }));

  const sceneStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: cameraX.value }, { translateY: cameraY.value }],
  }));

  const connectAndSign = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      // --- Transact #1: Authorize with wallet (gets address + auth token) ---
      const authResult = await transact(async (mobileWallet) => {
        const { accounts, auth_token } = await mobileWallet.authorize({
          identity: {
            name: "Solus City",
            uri: "https://soluscity.app",
            icon: "favicon.ico",
          },
          chain: "solana:devnet",
        });

        const base64Address = accounts[0].address;
        const pubkeyBytes = base64ToBytes(base64Address);
        const walletAddress = new PublicKey(pubkeyBytes).toBase58();

        return { walletAddress, base64Address, authToken: auth_token };
      });

      const { walletAddress, base64Address, authToken } = authResult;
      setWallet(walletAddress);

      // --- HTTP call outside transact: get challenge nonce from server ---
      const challengeRes = await api.get(`/auth/challenge?wallet=${walletAddress}`);
      const { message } = challengeRes.data as { nonce: string; message: string };

      // --- Transact #2: Reauthorize + sign the challenge message ---
      const signature = await transact(async (mobileWallet) => {
        await mobileWallet.reauthorize({
          auth_token: authToken,
          identity: {
            name: "Solus City",
            uri: "https://soluscity.app",
            icon: "favicon.ico",
          },
        });

        const messageBytes = new TextEncoder().encode(message);
        const signedPayloads = await mobileWallet.signMessages({
          addresses: [base64Address],
          payloads: [messageBytes],
        });

        return bs58.encode(signedPayloads[0]);
      });

      // --- HTTP call outside transact: verify signature and get JWT ---
      const verifyRes = await api.post("/auth/verify", {
        wallet: walletAddress,
        message,
        signature,
      });
      const { token } = verifyRes.data as { token: string };

      await AsyncStorage.setItem(TOKEN_KEY, token);
      navigation.reset({ index: 0, routes: [{ name: "Main" }] });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Connection failed";
      setError(msg);
      Alert.alert("Login failed", msg);
    } finally {
      setLoading(false);
    }
  }, [navigation]);

  return (
    <Animated.View style={[styles.bg, sceneStyle]}>
      <Animated.Image
        source={require("../../assets/images/SOLUS  CITY SCREEN.png")}
        style={[styles.bgImage, bgStyle]}
      />
      <SafeAreaView style={styles.container}>
        <StatusBar barStyle="light-content" backgroundColor="#0a0a0a" />
        <RainOverlay />
        <Animated.Image
          source={require("../../assets/effects/fog.png")}
          style={[styles.fog, fogStyle]}
        />
        <View style={styles.overlay} />
        <Animated.View pointerEvents="none" style={[styles.lightning, flashStyle]} />
        <View style={styles.content}>
          <View style={styles.logoBox}>
            <Image source={require("../../assets/images/app_icon.png")} style={styles.logoImage} />
          </View>
          <Text style={styles.title}>SOLUS CITY</Text>
          <Text style={styles.subtitle}>Text-based crime RPG on Solana</Text>

          <View style={styles.featureList}>
            <View style={styles.featureRow}>
              <Swords size={14} color="#555" strokeWidth={1.5} />
              <Text style={styles.feature}>Fight players for loot and rank</Text>
            </View>
            <View style={styles.featureRow}>
              <Dumbbell size={14} color="#555" strokeWidth={1.5} />
              <Text style={styles.feature}>Train your combat stats in the gym</Text>
            </View>
            <View style={styles.featureRow}>
              <Crosshair size={14} color="#555" strokeWidth={1.5} />
              <Text style={styles.feature}>Commit crimes for cash and XP</Text>
            </View>
            <View style={styles.featureRow}>
              <Trophy size={14} color="#555" strokeWidth={1.5} />
              <Text style={styles.feature}>Climb the leaderboard</Text>
            </View>
          </View>

          {wallet && (
            <Text style={styles.walletText}>
              {wallet.slice(0, 6)}...{wallet.slice(-4)}
            </Text>
          )}

          {error && <Text style={styles.errorText}>{error}</Text>}

          <NeonGlow>
            <Pressable
              style={({ pressed }) => [styles.button, loading && styles.buttonDisabled, pressed && { opacity: 0.75 }]}
              onPress={connectAndSign}
              disabled={loading}
            >
              {loading ? (
                <LoadingSpinner size={16} color="#9945FF" />
              ) : (
                <Text style={styles.buttonText}>CONNECT WALLET</Text>
              )}
            </Pressable>
          </NeonGlow>
          <Text style={styles.footer}>Powered by Solana</Text>
        </View>
      </SafeAreaView>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  bg: {
    flex: 1,
    backgroundColor: "#0a0a0a",
    overflow: "hidden",
  },
  bgImage: {
    ...StyleSheet.absoluteFillObject,
    width: "112%",
    height: "112%",
    left: "-6%",
    top: "-6%",
    resizeMode: "cover",
  },
  container: {
    flex: 1,
    backgroundColor: "transparent",
  },
  overlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(8,8,8,0.48)",
  },
  lightning: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "#b8e3ff",
  },
  fog: {
    ...StyleSheet.absoluteFillObject,
    resizeMode: "cover",
  },
  content: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    padding: 24,
  },
  logoBox: {
    width: 88,
    height: 88,
    borderRadius: 24,
    backgroundColor: "rgba(10,10,10,0.7)",
    borderWidth: 1,
    borderColor: "rgba(153,69,255,0.28)",
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 20,
    overflow: "hidden",
  },
  logoImage: {
    width: 78,
    height: 78,
    borderRadius: 18,
    resizeMode: "cover",
  },
  title: {
    fontSize: 28,
    fontWeight: "900",
    color: "#eee",
    letterSpacing: 6,
    marginBottom: 4,
  },
  subtitle: {
    fontSize: 12,
    color: "#555",
    marginBottom: 32,
    fontWeight: "600",
  },
  featureList: {
    marginBottom: 32,
    gap: 10,
  },
  featureRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  feature: {
    color: "#555",
    fontSize: 12,
    fontWeight: "600",
  },
  walletText: {
    fontSize: 11,
    color: "#9945FF",
    marginBottom: 12,
    fontFamily: "monospace",
    fontWeight: "700",
  },
  errorText: {
    color: "#ef5350",
    marginBottom: 12,
    textAlign: "center",
    fontSize: 11,
  },
  button: {
    backgroundColor: "#1a0a2e",
    borderWidth: 1,
    borderColor: "rgba(153,69,255,0.3)",
    paddingHorizontal: 48,
    paddingVertical: 14,
    borderRadius: 6,
    minWidth: 220,
    alignItems: "center",
  },
  buttonDisabled: {
    backgroundColor: "#111",
    borderColor: "#222",
  },
  buttonText: {
    color: "#9945FF",
    fontWeight: "700",
    fontSize: 11,
    letterSpacing: 2,
  },
  footer: {
    color: "#333",
    fontSize: 9,
    marginTop: 24,
    letterSpacing: 2,
    fontWeight: "700",
    textTransform: "uppercase",
  },
});
