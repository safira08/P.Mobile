/**
 * =========================================================================
 * [WEEK 14 - TASK 02] : GLOBAL REACT ERROR BOUNDARY
 * =========================================================================
 * Menangkap error runtime/render yang tidak terduga (Unexpected State) agar
 * aplikasi tidak langsung crash atau menampilkan layar kosong, lalu memberi
 * pesan aman bagi pengguna serta tombol pemulihan (Muat Ulang).
 * =========================================================================
 */

import React, { Component, ErrorInfo, ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { logger } from '../utils/logger';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

export default class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = {
    hasError: false,
  };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    logger.error('ErrorBoundary', error, {
      componentStack: info.componentStack?.slice(0, 300),
    });
  }

  private handleReset = (): void => {
    this.setState({ hasError: false });
  };

  render(): ReactNode {
    if (this.state.hasError) {
      return (
        <SafeAreaView style={styles.safeArea}>
          <View style={styles.card}>
            <View style={styles.iconCircle}>
              <Text style={styles.iconText}>!</Text>
            </View>
            <Text style={styles.title}>Terjadi Kendala Sementara</Text>
            <Text style={styles.message}>
              Aplikasi mengalami kondisi yang tidak terduga. Data Anda tetap aman — silakan muat
              ulang tampilan untuk melanjutkan.
            </Text>
            <Pressable
              style={styles.retryBtn}
              onPress={this.handleReset}
              accessibilityRole="button"
              accessibilityLabel="Muat Ulang Aplikasi"
            >
              <Text style={styles.retryBtnText}>🔄 Muat Ulang</Text>
            </Pressable>
          </View>
        </SafeAreaView>
      );
    }

    return this.props.children;
  }
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#F8FAFC',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  card: {
    width: '100%',
    maxWidth: 400,
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 24,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  iconCircle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: '#FEF2F2',
    borderWidth: 1.5,
    borderColor: '#FECACA',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  iconText: {
    fontSize: 28,
    fontWeight: '900',
    color: '#DC2626',
  },
  title: {
    fontSize: 18,
    fontWeight: '800',
    color: '#0F2850',
    textAlign: 'center',
    marginBottom: 8,
  },
  message: {
    fontSize: 13.5,
    color: '#475569',
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: 20,
  },
  retryBtn: {
    width: '100%',
    backgroundColor: '#0F2850',
    paddingVertical: 12,
    borderRadius: 12,
    alignItems: 'center',
  },
  retryBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '800',
  },
});
