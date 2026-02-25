import type { Metadata } from 'next';
import MapWrapper from '../../components/MapWrapper';

export const metadata: Metadata = {
  title: 'STM Live · Montréal Transit',
};

export default function MapPage() {
  return <MapWrapper />;
}
