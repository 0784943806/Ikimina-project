import authCommunity from '../../assets/illustrations/auth-community.svg';

const ILLUSTRATIONS = {
  authCommunity: {
    src: authCommunity,
    width: 640,
    height: 480
  }
};

export default function Illustration({
  name,
  alt = '',
  decorative = false,
  className = '',
  width,
  height,
  loading = 'lazy',
  fetchPriority = 'auto',
  sizes,
  ...rest
}) {
  const asset = ILLUSTRATIONS[name];

  if (!asset) {
    if (import.meta.env.DEV) {
      console.warn(`Unknown illustration: ${name}`);
    }
    return null;
  }

  const isDecorative = decorative || !alt;

  return (
    <img
      src={asset.src}
      alt={isDecorative ? '' : alt}
      role={isDecorative ? 'presentation' : undefined}
      width={width ?? asset.width}
      height={height ?? asset.height}
      loading={loading}
      fetchPriority={fetchPriority}
      decoding="async"
      draggable="false"
      sizes={sizes}
      className={className}
      {...rest}
    />
  );
}

export { ILLUSTRATIONS };
