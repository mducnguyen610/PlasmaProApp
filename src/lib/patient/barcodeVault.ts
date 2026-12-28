import { isRunningInExpoGo } from 'expo';
import type { PictureRef } from 'expo-camera';
import { requireOptionalNativeModule } from 'expo-modules-core';
import { Platform } from 'react-native';
import type { Scan } from './barcode';

// One installation per hospital. Never put any cryptographic secret in EXPO_PUBLIC_*.
export const demoBarcodeMode = Platform.OS === 'ios' || (Platform.OS === 'android' && isRunningInExpoGo());
export const hospitalSite = process.env.EXPO_PUBLIC_HOSPITAL_ID?.trim() || 'local-single-site';
export const barcodeVault =
  Platform.OS === 'android'
    ? requireOptionalNativeModule<{
        inspect(picture: PictureRef, site: string, first: boolean): Promise<Scan | null>;
        inspectChecked?(
          picture: PictureRef,
          site: string,
          first: boolean,
          expected: string,
        ): Promise<(Scan & { photo: string }) | null>;
        discard(token: string): Promise<void>;
        save(token: string, patient: string, digest: string, first: boolean): Promise<boolean>;
        read(token: string, patient: string, digest: string): Promise<string>;
        remove(token: string): Promise<boolean>;
      }>('PlasmaBarcode')
    : null;

export const canScanPatient = demoBarcodeMode || !!barcodeVault;
