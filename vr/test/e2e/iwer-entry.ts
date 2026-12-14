// Installs the IWER WebXR emulator (a Meta Quest 3 with Touch controllers) before the app loads.
import { XRDevice, metaQuest3 } from 'iwer';

const device = new XRDevice(metaQuest3);
// Chromium has a native navigator.xr (with no headset), so the emulator must replace it.
device.installRuntime({ forceInstall: true });
(window as unknown as { __iwer: XRDevice }).__iwer = device;
