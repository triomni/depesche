import type { ColorValue } from "react-native";
import Svg, { Path } from "react-native-svg";
import { withUniwind } from "uniwind";

const ThemedPath = withUniwind(Path);

export function T3Wordmark(props: {
  readonly height: number;
  readonly color?: ColorValue;
  readonly colorClassName?: string;
}) {
  const aspectRatio = 94.3941 / 56.96;
  return (
    <Svg
      accessibilityLabel="T3"
      height={props.height}
      width={props.height * aspectRatio}
      viewBox="15.5309 37 94.3941 56.96"
    >
      <ThemedPath
        d="M31.181 49.268L53.089 37.000V49.268L41.697 55.841V75.119L53.089 81.692V93.960L31.181 81.692ZM94.275 49.268L72.367 37.000V49.268L83.759 55.841V75.119L72.367 81.692V93.960L94.275 81.692ZM57.470 60.222H67.986V70.738H57.470Z"
        color={props.color}
        colorClassName={props.colorClassName}
        fill="currentColor"
      />
    </Svg>
  );
}
