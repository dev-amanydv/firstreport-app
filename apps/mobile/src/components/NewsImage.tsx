import { useState } from "react";
import { Image, type ImageProps } from "expo-image";
import { sizedImage } from "../lib/imageUrl";

type Props = Omit<ImageProps, "source" | "onError"> & { uri: string; onError?: () => void };

// An outlet's photo at the size the app needs. If the outlet has no smaller copy, the original loads instead;
// onError fires only when that fails too.
export function NewsImage({ uri, onError, ...props }: Props) {
  // The photo whose smaller copy failed, so a new uri starts over by itself.
  const [originalFor, setOriginalFor] = useState<string | null>(null);
  const sized = sizedImage(uri);
  const source = originalFor === uri ? uri : sized;
  return (
    <Image
      cachePolicy="memory-disk"
      contentFit="cover"
      {...props}
      source={{ uri: source }}
      onError={() => {
        if (source !== uri) setOriginalFor(uri);
        else onError?.();
      }}
    />
  );
}
