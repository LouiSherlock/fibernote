import { Avatar, Style } from "@dicebear/core";
import critters from "@dicebear/styles/critters.json" with { type: "json" };

const avatarStyle = new Style(critters);

export function createAvatarDataUri(seed: string) {
  return new Avatar(avatarStyle, { seed }).toDataUri();
}
