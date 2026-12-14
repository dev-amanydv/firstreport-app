import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import * as ImagePicker from "expo-image-picker";
import { AVATAR_MAX_BYTES, AVATAR_PX } from "@fr/shared";

import type { Picked } from "../lib/profile";

export type PickedPhoto = Picked;

// Opens the camera (front-facing) or the photo library with a square crop. The library needs no permission
// (the system picker); the camera does, and "denied" lets the screen offer Settings.
export async function pickPhoto(from: "camera" | "library"): Promise<PickedPhoto | "cancelled" | "denied"> {
  const options: ImagePicker.ImagePickerOptions = { mediaTypes: "images", allowsEditing: true, aspect: [1, 1], shape: "oval", quality: 1 };
  let result: ImagePicker.ImagePickerResult;
  if (from === "camera") {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) return "denied";
    result = await ImagePicker.launchCameraAsync({ ...options, cameraType: ImagePicker.CameraType.front });
  } else {
    result = await ImagePicker.launchImageLibraryAsync(options);
  }
  const asset = result.canceled ? null : result.assets[0];
  return asset ? { uri: asset.uri, width: asset.width, height: asset.height } : "cancelled";
}

// A centred square, AVATAR_PX wide, as base64 JPEG. Android's crop does not always hold the aspect, so the
// square is cut here too. Quality steps down in the rare case the file is still over the API's limit.
export async function avatarJpeg(photo: PickedPhoto): Promise<string> {
  const side = Math.min(photo.width, photo.height);
  const image = await ImageManipulator.manipulate(photo.uri)
    .crop({ originX: (photo.width - side) / 2, originY: (photo.height - side) / 2, width: side, height: side })
    .resize({ width: AVATAR_PX, height: AVATAR_PX })
    .renderAsync();
  for (const compress of [0.82, 0.6, 0.4]) {
    const { base64 } = await image.saveAsync({ format: SaveFormat.JPEG, compress, base64: true });
    if (base64 && (base64.length * 3) / 4 <= AVATAR_MAX_BYTES) return base64;
  }
  throw new Error("photo too large");
}
