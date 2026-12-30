import * as Device from 'expo-device';
import { CameraView } from 'expo-camera';
import { Platform } from 'react-native';
import { getRecognizer, V5_ID } from '../ai';
import type { DeviceCapabilities } from './types';

export async function inspectCapabilities(permission: string): Promise<DeviceCapabilities> {
  let cameraSupported: boolean | null = null;
  try {
    cameraSupported = await CameraView.isAvailableAsync();
  } catch {
    /* Unknown is not unsupported. */
  }
  return {
    platform: Platform.OS,
    model: Device.modelName,
    osVersion: Device.osVersion,
    cameraSupported,
    cameraPermission: permission,
    measurementProfileAvailable: false,
    segmentationModelAvailable: getRecognizer().id === V5_ID,
  };
}
