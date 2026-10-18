import { Composition } from "remotion";
import { RallyIntro } from "./RallyIntro";

export const RemotionRoot: React.FC = () => {
  return (
    <>
      <Composition
        id="RallyIntro"
        component={RallyIntro}
        durationInFrames={210}
        fps={30}
        width={1920}
        height={1080}
      />
    </>
  );
};
