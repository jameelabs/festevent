import { coreColor, coreAlpha } from '@/constants/coreTheme';
import { ui } from '@/constants/designSystem';
import React, { useState } from 'react';
import { View, Text, ScrollView, TouchableOpacity, ActivityIndicator, TextInput, useWindowDimensions } from 'react-native';
import { useGoBack } from '../../../core/hooks/useGoBack';
import { SsfCard } from '../../../components/ui/SsfCard';
import { SsfButton } from '../../../components/ui/SsfButton';
import { ConfirmActionModal } from '@/components/ui/ConfirmActionModal';
import { useSchedule } from '../../../core/hooks/useSchedule';
import { ArrowLeft, Trash2, MapPin, Edit3, Plus } from 'lucide-react-native';
import { getResponsiveModalLayout } from '@/core/utils/responsiveWidget';

export default function VenuesManagement() {
  const goBack = useGoBack('/(admin)/schedule');
  const { width, height } = useWindowDimensions();
  const venueModalLayout = getResponsiveModalLayout(width, height, 'formCompact', { allowBottomSheetOnPhone: true });
  const { venues, isLoadingVenues, createVenue, updateVenue, deleteVenue, isCreatingVenue, isUpdatingVenue, isDeletingVenue } = useSchedule();

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [capacity, setCapacity] = useState('');
  const [locationStr, setLocationStr] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);
  const [pendingDeleteVenue, setPendingDeleteVenue] = useState<{ id: string; name: string } | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const resetForm = () => {
    setName('');
    setCapacity('');
    setLocationStr('');
    setEditingId(null);
    setFormError(null);
    setIsModalOpen(false);
  };

  const openEdit = (venue: any) => {
    setName(venue.name);
    setCapacity(venue.capacity ? venue.capacity.toString() : '');
    setLocationStr(venue.location || '');
    setEditingId(venue.id);
    setFormError(null);
    setIsModalOpen(true);
  };

  const handleSave = async () => {
    if (!name.trim()) {
      setFormError('Venue name is required.');
      return;
    }
    setFormError(null);

    try {
      const payload = {
        name: name.trim(),
        capacity: capacity ? parseInt(capacity, 10) : null,
        location: locationStr.trim() || null,
      };

      if (editingId) {
        await updateVenue({ id: editingId, payload });
        setFeedback({ tone: 'ok', text: `Venue "${payload.name}" updated.` });
      } else {
        await createVenue(payload);
        setFeedback({ tone: 'ok', text: `Venue "${payload.name}" created.` });
      }
      resetForm();
    } catch (error: any) {
      setFormError(error?.message || 'Unable to save venue.');
    }
  };

  const confirmDeleteVenue = async () => {
    if (!pendingDeleteVenue) return;
    setDeleteError(null);
    try {
      await deleteVenue(pendingDeleteVenue.id);
      const removedName = pendingDeleteVenue.name;
      setPendingDeleteVenue(null);
      setFeedback({ tone: 'ok', text: `Venue "${removedName}" deleted.` });
    } catch (err: any) {
      setDeleteError(err?.message || 'Failed to delete venue.');
    }
  };

  if (isLoadingVenues) return <ActivityIndicator color={coreColor("#1B6B3A", 'primaryText')} style={{ marginTop: 40 }} />;

  return (
    <View className="flex-1 bg-ssf-bg">
      <ScrollView className="flex-1 px-4 pt-4" contentContainerStyle={{ paddingBottom: 112, maxWidth: 960, width: '100%', alignSelf: 'center' }}>
        <View className="flex-row flex-wrap items-center justify-between gap-3 mb-6">
          <View className="flex-row items-center">
            <TouchableOpacity onPress={goBack} className="mr-3 p-2 bg-ssf-surface rounded-full border border-ssf-border">
              <ArrowLeft size={20} color={ui.colors.text} />
            </TouchableOpacity>
            <Text className="text-2xl font-poppins-black text-ssf-text">Venues</Text>
          </View>
          <TouchableOpacity
            onPress={() => { resetForm(); setIsModalOpen(true); }}
            className="bg-button-primary px-4 py-2.5 rounded-xl flex-row items-center gap-x-2"
          >
            <Plus size={16} color={ui.colors.buttonForeground} />
            <Text className="font-poppins-bold text-xs text-button-foreground">Add Venue</Text>
          </TouchableOpacity>
        </View>

        {feedback && (
          <View
            className={`mb-4 flex-row items-center justify-between rounded-xl border p-3.5 ${
              feedback.tone === 'ok'
                ? 'border-core-success-soft-emerald-200 bg-core-success-soft-emerald-50'
                : 'border-core-danger-red-200 bg-core-danger-red-50'
            }`}
          >
            <Text className="flex-1 font-poppins text-xs text-ssf-text">{feedback.text}</Text>
            <TouchableOpacity onPress={() => setFeedback(null)} className="px-2 py-1">
              <Text className="font-poppins-bold text-xs text-ssf-text-muted">Dismiss</Text>
            </TouchableOpacity>
          </View>
        )}

        {venues.length === 0 ? (
          <SsfCard className="items-center py-10">
            <MapPin size={48} color={ui.colors.border} className="mb-4" />
            <Text className="font-poppins text-ssf-text-muted">No venues created yet.</Text>
          </SsfCard>
        ) : (
          <View className="gap-y-3">
            {venues.map((venue: any) => (
              <SsfCard key={venue.id} className="flex-row flex-wrap justify-between items-center gap-3 p-4">
                <View className="flex-1" style={{ minWidth: 180 }}>
                  <Text className="font-poppins-bold text-base text-ssf-text">{venue.name}</Text>
                  <Text className="font-poppins text-xs text-ssf-text-muted mt-0.5">
                    Capacity: {venue.capacity || 'N/A'} • {venue.location || 'No location set'}
                  </Text>
                </View>
                <View className="flex-row items-center gap-x-2">
                  <TouchableOpacity
                    onPress={() => openEdit(venue)}
                    accessibilityRole="button"
                    accessibilityLabel={`Edit ${venue.name}`}
                    className="flex-row items-center gap-1.5 px-3 py-2 bg-core-surface-muted-gray-50 border border-ssf-border rounded-lg"
                  >
                    <Edit3 size={15} color={coreColor("#4B5563", 'text')} />
                    <Text className="font-poppins-bold text-xs text-ssf-text">Edit</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={() => {
                      setDeleteError(null);
                      setPendingDeleteVenue({ id: venue.id, name: venue.name });
                    }}
                    accessibilityRole="button"
                    accessibilityLabel={`Delete ${venue.name}`}
                    className="flex-row items-center gap-1.5 px-3 py-2 bg-core-danger-soft-red-50 border border-core-danger-red-200 rounded-lg"
                  >
                    <Trash2 size={15} color={coreColor("#DC2626", 'danger')} />
                    <Text className="font-poppins-bold text-xs text-core-danger-red-700">Delete</Text>
                  </TouchableOpacity>
                </View>
              </SsfCard>
            ))}
          </View>
        )}
      </ScrollView>

      {isModalOpen && (
        <View style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, backgroundColor: coreAlpha(coreColor('#000000', 'overlay'), 0.5), justifyContent: venueModalLayout.useBottomSheet ? 'flex-end' : 'center', alignItems: 'center', zIndex: 50, padding: venueModalLayout.outerPadding }}>
          <View style={{ backgroundColor: ui.colors.surface, borderTopLeftRadius: venueModalLayout.borderRadius, borderTopRightRadius: venueModalLayout.borderRadius, borderBottomLeftRadius: venueModalLayout.useBottomSheet ? 0 : venueModalLayout.borderRadius, borderBottomRightRadius: venueModalLayout.useBottomSheet ? 0 : venueModalLayout.borderRadius, borderWidth: 1, borderColor: ui.colors.border, width: venueModalLayout.width, maxHeight: venueModalLayout.maxHeight, overflow: 'hidden' }}>
            <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: venueModalLayout.bodyPaddingX, paddingVertical: venueModalLayout.bodyPaddingY }}>
              <Text className="font-poppins-bold text-lg mb-4 text-ssf-text">
                {editingId ? 'Edit Venue' : 'Add Venue'}
              </Text>

              <View className="gap-y-4 mb-5">
                <View>
                  <Text className="font-poppins text-xs text-ssf-text-muted mb-1">Venue Name *</Text>
                  <TextInput className="border border-ssf-border rounded-xl p-3 font-poppins text-sm text-ssf-text" value={name} onChangeText={setName} placeholder="e.g. Stage 1 (Main)" />
                </View>
                <View>
                  <Text className="font-poppins text-xs text-ssf-text-muted mb-1">Capacity</Text>
                  <TextInput className="border border-ssf-border rounded-xl p-3 font-poppins text-sm text-ssf-text" value={capacity} onChangeText={setCapacity} keyboardType="numeric" placeholder="e.g. 500" />
                </View>
                <View>
                  <Text className="font-poppins text-xs text-ssf-text-muted mb-1">Location Details</Text>
                  <TextInput className="border border-ssf-border rounded-xl p-3 font-poppins text-sm text-ssf-text" value={locationStr} onChangeText={setLocationStr} placeholder="e.g. Near Main Gate" />
                </View>
                {formError ? (
                  <Text className="font-poppins text-xs text-core-danger-red-700">{formError}</Text>
                ) : null}
              </View>

              <View className="flex-row gap-x-3">
                <SsfButton label="Cancel" variant="outline" className="flex-1" onPress={resetForm} />
                <SsfButton
                  label={isCreatingVenue || isUpdatingVenue ? "Saving..." : "Save"}
                  className="flex-1"
                  onPress={handleSave}
                  disabled={isCreatingVenue || isUpdatingVenue}
                />
              </View>
            </ScrollView>
          </View>
        </View>
      )}

      <ConfirmActionModal
        visible={!!pendingDeleteVenue}
        title="Delete Venue"
        message={
          pendingDeleteVenue
            ? `Delete "${pendingDeleteVenue.name}" permanently? Any scheduled sessions linked to this venue may need to be reassigned.`
            : ''
        }
        confirmLabel="Delete Venue"
        tone="danger"
        loading={isDeletingVenue}
        errorMessage={deleteError}
        onCancel={() => {
          if (!isDeletingVenue) {
            setPendingDeleteVenue(null);
            setDeleteError(null);
          }
        }}
        onConfirm={() => void confirmDeleteVenue()}
      />
    </View>
  );
}
