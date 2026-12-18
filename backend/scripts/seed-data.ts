import { Product } from '../src/domain/product';

/** Dummy catalog. Prices are integer cents (COP). Images are served by the frontend. */
export const SEED_PRODUCTS: Product[] = [
  {
    id: '6f1c2f9a-1b7e-4f0e-9a51-3f3c1d2b7a10',
    name: 'Audífonos inalámbricos Aurora',
    description:
      'Cancelación activa de ruido, 30 horas de batería y carga rápida por USB-C. Almohadillas de espuma viscoelástica para uso prolongado.',
    priceInCents: 24_990_000,
    currency: 'COP',
    stock: 8,
    imageUrl: '/images/products/aurora-headphones.svg',
  },
  {
    id: '2b4d8e61-7c3a-4f5b-8e2d-9a1b3c5d7e90',
    name: 'Parlante portátil Brisa',
    description: 'Sonido 360°, resistente al agua IPX7 y 12 horas de reproducción continua.',
    priceInCents: 15_990_000,
    currency: 'COP',
    stock: 5,
    imageUrl: '/images/products/brisa-speaker.svg',
  },
  {
    id: '9c7e5a3b-1d2f-4e6a-8b9c-0d1e2f3a4b5c',
    name: 'Reloj deportivo Cumbre',
    description: 'GPS integrado, monitor de ritmo cardíaco y 7 días de autonomía.',
    priceInCents: 32_990_000,
    currency: 'COP',
    stock: 3,
    imageUrl: '/images/products/cumbre-watch.svg',
  },
];
