// Metro resolves an imported PNG to an image source; TypeScript needs telling.
declare module '*.png' {
  import type { ImageSourcePropType } from 'react-native';

  const source: ImageSourcePropType;
  export default source;
}
