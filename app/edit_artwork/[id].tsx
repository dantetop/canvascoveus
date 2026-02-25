import React from 'react';
import { useLocalSearchParams } from 'expo-router';
import EditModal from '@components/EditModal';
import { safeBack } from 'lib/safeBack';

export default function EditArtworkScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();

  // Only render if we have a valid ID
  if (typeof id !== 'string') {
    return null; // or a spinner if you want
  }

  // The modal visibility is directly derived from the presence of a valid ID
  const handleClose = () => {
    safeBack(); // go back and unmount this screen
  };

  return (
    <EditModal
      key={id}          // ensures fresh mount for different artworks
      visible={true}    // always visible when this screen is active
      onClose={handleClose}
      artworkId={id}
    />
  );
}
