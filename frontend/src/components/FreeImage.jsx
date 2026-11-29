import React from 'react';

/**
 * Imagen libre, sin marco, sin tarjeta, sin borde y sin sombra.
 * Utiliza <picture> con WebP cuando existe y respaldo PNG.
 */
export default function FreeImage({
  src,
  webpSrc = null,
  alt,
  priority = false,
  className = 'free-image',
  style = {},
}) {
  return (
    <picture style={{ display: 'block', background: 'transparent', border: 0, boxShadow: 'none' }}>
      {webpSrc && <source srcSet={webpSrc} type="image/webp" />}
      <img
        src={src}
        alt={alt}
        loading={priority ? 'eager' : 'lazy'}
        fetchPriority={priority ? 'high' : undefined}
        className={className}
        style={{
          background: 'transparent',
          border: 0,
          boxShadow: 'none',
          objectFit: 'contain',
          maxWidth: '100%',
          height: 'auto',
          ...style,
        }}
      />
    </picture>
  );
}
