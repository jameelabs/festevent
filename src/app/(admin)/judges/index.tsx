import { coreColor } from '@/constants/coreTheme';
import { formatScheduleTime } from '@/core/utils/scheduleTime';
import { normalizeScheduleLifecycleStatus } from '@/core/utils/scheduleLifecycle';
import { Modal } from '@/components/ui/CoreModal';
import { ui } from '@/constants/designSystem';
import { getResponsiveModalLayout } from '@/core/utils/responsiveWidget';
import React, { useState, useMemo } from 'react';
import { View, Text, ScrollView, TouchableOpacity, ActivityIndicator, Alert, Clipboard, Linking, TextInput, useWindowDimensions, Platform } from 'react-native';
import { useRouter } from 'expo-router';
import {
  Users,
  Search,
  Plus,
  MoreVertical,
  CheckCircle2,
  X,
  MapPin,
  Clock,
  QrCode,
  Copy,
  Share2,
  RefreshCw,
  Activity,
  Printer,
  ArrowLeft,
  Trash2,
  UserCheck,
  Phone,
  Key,
  ListFilter,
  ClipboardCheck
} from 'lucide-react-native';
import { SsfCard } from '../../../components/ui/SsfCard';
import { getPortalCardAccent, getPortalCardColumns, getPortalCardWidth, PORTAL_CARD_GAP } from '../../../components/admin/portalCardLayout';
import { SsfButton } from '../../../components/ui/SsfButton';
import { SsfInput } from '../../../components/ui/SsfInput';
import { useJudges } from '../../../core/hooks/useJudges';
import { getCurrentOriginAppUrl } from '@/core/utils/appUrls';
import { useAuthStore } from '../../../core/store/authStore';
import { getCategoryFilterOptions } from '../../../core/utils/categoryFilterOptions';
import { judgeTokenService } from '../../../services/judgeTokenService';
import { useSchedule } from '../../../core/hooks/useSchedule';
import { apiClient } from '../../../core/config/apiClient';
import QRCode from 'react-native-qrcode-svg';
import { SsfTableSkeleton } from '../../../components/ui/SsfSkeleton';
import { SsfSelectMenu } from '../../../components/ui/SsfSelectMenu';
import { FesteventLogo } from '../../../components/ui/FesteventLogo';
import { codeLetterAt } from '../../../core/utils/codeLetters';
import { buildJudgeEvaluationSheetPrintDocument } from '@/core/utils/judgeEvaluationSheetPrint';
import { ConfirmActionModal } from '@/components/ui/ConfirmActionModal';
import { useQueryClient } from '@tanstack/react-query';
import { useFestival } from '../../../core/hooks/useFestival';
import { isUnscheduledJudgeProgram, mergeJudgePrograms } from '../../../core/utils/judgeProgramList';

function isEligibleJudgeSchedule(schedule: any): boolean {
  if (!schedule) return false;
  if (isUnscheduledJudgeProgram(schedule)) return true;
  const status = normalizeScheduleLifecycleStatus(schedule?.status ?? 'scheduled');
  return status === 'completed' || ((status === 'scheduled' || status === 'ongoing') && schedule?.is_postponed !== true);
}

export default function JudgesPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { user, tenant_id } = useAuthStore();
  const {
    judges,
    isLoadingJudges,
    createJudge,
    deleteJudge,
    assignJudges,
    removeJudgeFromSchedule,
  } = useJudges();
  const { schedules, venues } = useSchedule();
  const { useActiveFestival, useItems } = useFestival();
  const { data: activeFestival } = useActiveFestival();
  const { data: activeItems = [] } = useItems(activeFestival?.id);
  const unifiedPrograms = useMemo(
    () => mergeJudgePrograms(schedules as any[], activeItems as any[]),
    [schedules, activeItems],
  );
  const { width, height } = useWindowDimensions();
  const judgeModalLayout = getResponsiveModalLayout(width, height, 'formMedium', { allowBottomSheetOnPhone: true });
  const judgeWideModalLayout = getResponsiveModalLayout(width, height, 'formWide', { allowBottomSheetOnPhone: true });
  const isCompactLayout = width < 1280;
  const [cardsWidth, setCardsWidth] = useState(0);
  const cardsAvailableWidth = cardsWidth || width - 32;
  const cardColumns = getPortalCardColumns(cardsAvailableWidth);
  const cardWidth = getPortalCardWidth(cardsAvailableWidth, cardColumns, Platform.OS === 'web');

  const [activeTab, setActiveTab] = useState<'judges' | 'assignments'>('judges');

  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [printRowCount, setPrintRowCount] = useState(0);
  const [printRowCountScheduleId, setPrintRowCountScheduleId] = useState<string | null>(null);
  const [isLoadingPrintRowCount, setIsLoadingPrintRowCount] = useState(false);
  const [printRowCountError, setPrintRowCountError] = useState<string | null>(null);
  const [printRowCountRetry, setPrintRowCountRetry] = useState(0);
  const [isPreparingPrint, setIsPreparingPrint] = useState(false);
  const [printError, setPrintError] = useState<string | null>(null);
  const [isTokenModalOpen, setIsTokenModalOpen] = useState(false);
  const [isPanelEditModalOpen, setIsPanelEditModalOpen] = useState(false);
  const [selectedScheduleForPanel, setSelectedScheduleForPanel] = useState<any>(null);
  const [selectedJudgeIdsForPanel, setSelectedJudgeIdsForPanel] = useState<string[]>([]);
  const [panelJudgeSearchQuery, setPanelJudgeSearchQuery] = useState('');

  const [form, setForm] = useState({ name: '', phone: '', specialization: '' });
  const [selectedJudgeForToken, setSelectedJudgeForToken] = useState<any>(null);
  const [selectedScheduleId, setSelectedScheduleId] = useState<string>('');
  const isPrintBlocked = isLoadingPrintRowCount
    || !!printRowCountError
    || isPreparingPrint
    || printRowCountScheduleId !== selectedScheduleId;
  const [generatedToken, setGeneratedToken] = useState<string | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [deletingJudgeId, setDeletingJudgeId] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [eventSearchQuery, setEventSearchQuery] = useState('');
  const [panelErrorMessage, setPanelErrorMessage] = useState<string | null>(null);
  const [actionFeedback, setActionFeedback] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);
  const [confirmState, setConfirmState] = useState<{
    title: string;
    message: string;
    confirmLabel: string;
    error?: string | null;
    busy?: boolean;
    onConfirm: () => Promise<void>;
  } | null>(null);

  React.useEffect(() => {
    if (!selectedScheduleId) {
      setPrintRowCount(0);
      setPrintRowCountScheduleId(null);
      setPrintRowCountError(null);
      setIsLoadingPrintRowCount(false);
      return;
    }

    if (String(selectedScheduleId).startsWith('unscheduled:')) {
      setPrintRowCount(0);
      setPrintRowCountScheduleId(null);
      setPrintRowCountError(null);
      setIsLoadingPrintRowCount(false);
      return;
    }

    const schedule = unifiedPrograms.find((s) => s.id === selectedScheduleId);
    if (!schedule?.item_id) {
      setPrintRowCount(0);
      setPrintRowCountScheduleId(null);
      setPrintRowCountError('Could not find the event details. Retry before printing.');
      setIsLoadingPrintRowCount(false);
      return;
    }

    let isCurrentRequest = true;
    setIsLoadingPrintRowCount(true);
    setPrintRowCountError(null);
    const loadPrintRowCount = async () => {
      try {
        const { count, error } = await apiClient.rpc('get_schedule_registrations', {
          p_schedule_id: selectedScheduleId,
        }, { head: true, count: 'exact' })
          .or('status.is.null,status.not.in.(rejected,cancelled,canceled)');
        if (!isCurrentRequest) return;
        if (error || count === null) {
          setPrintRowCountError('Could not load the participant count. Retry before printing.');
          return;
        }
        setPrintRowCount(count);
        if (count === 0) {
          setPrintRowCountScheduleId(null);
          setPrintRowCountError('No active entries were found for this event.');
          return;
        }
        setPrintRowCountScheduleId(selectedScheduleId);
      } catch {
        if (isCurrentRequest) {
          setPrintRowCountError('Could not load the participant count. Retry before printing.');
        }
      } finally {
        if (isCurrentRequest) setIsLoadingPrintRowCount(false);
      }
    };
    void loadPrintRowCount();

    return () => { isCurrentRequest = false; };
  }, [selectedScheduleId, schedules, printRowCountRetry]);

  React.useEffect(() => {
    if (!isGenerating) return;
    const timeoutId = setTimeout(() => {
      setIsGenerating(false);
      setErrorMessage('The server took too long to regenerate the code. Please try again.');
    }, 16000);
    return () => clearTimeout(timeoutId);
  }, [isGenerating]);

  // Pending Approvals State
  const [pendingTokens, setPendingTokens] = useState<any[]>([]);
  const [allTokens, setAllTokens] = useState<any[]>([]);
  const [workflowStatusBySchedule, setWorkflowStatusBySchedule] = useState<Record<string, any>>({});

  const fetchJudgeManagementData = React.useCallback(async () => {
    if (!tenant_id) return;

    const [
      { data: tokenData, error: tokenError },
      { data: workflowData, error: workflowError },
    ] = await Promise.all([
      apiClient
        .from('judge_tokens')
        .select(`
          id,
          token,
          judge_id,
          schedule_id,
          status,
          is_used,
          is_revoked,
          expires_at,
          created_at
        `)
        .eq('tenant_id', tenant_id)
        .order('created_at', { ascending: false }),
      apiClient.rpc('get_judge_management_status', {
        p_tenant_id: tenant_id,
      }),
    ]);

    if (tokenError) {
      console.error('[JudgeManagement] Failed to load tokens:', tokenError);
    } else {
      const now = Date.now();
      const activeTokens = (tokenData ?? []).filter((token: any) =>
        !token.is_used
        && !token.is_revoked
        && token.status !== 'rejected'
        && (!token.expires_at || new Date(token.expires_at).getTime() > now)
      );
      setAllTokens(activeTokens);
      setPendingTokens(
        activeTokens.filter((token: any) => token.status === 'pending_approval')
      );
    }

    if (workflowError) {
      console.error('[JudgeManagement] Failed to load workflow status:', workflowError);
    } else {
      const statusMap = Object.fromEntries(
        (workflowData ?? []).map((status: any) => [status.schedule_id, status])
      );
      setWorkflowStatusBySchedule(statusMap);
    }
  }, [tenant_id]);

  // Fetch and subscribe to token, mark and assignment changes.
  React.useEffect(() => {
    if (!tenant_id) return;

    fetchJudgeManagementData();

    const channel = apiClient
      .channel(`admin_judge_management_${tenant_id}_${Math.random().toString(36).substring(7)}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'judge_tokens', filter: `tenant_id=eq.${tenant_id}` },
        fetchJudgeManagementData
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'mark_entries', filter: `tenant_id=eq.${tenant_id}` },
        fetchJudgeManagementData
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'schedule_judge_assignments', filter: `tenant_id=eq.${tenant_id}` },
        fetchJudgeManagementData
      )
      .subscribe();

    return () => {
      apiClient.removeChannel(channel);
    };
  }, [tenant_id, fetchJudgeManagementData]);

  const handleApproveToken = async (tokenId: string) => {
    try {
      await judgeTokenService.approveLogin(tokenId);
      await fetchJudgeManagementData();
    } catch (error: any) {
      Alert.alert('Error', error.message);
    }
  };

  const handleRejectToken = async (tokenId: string) => {
    try {
      await judgeTokenService.rejectLogin(tokenId);
      await fetchJudgeManagementData();
    } catch (error: any) {
      Alert.alert('Error', error.message);
    }
  };

  // Filters for Assignments Tab
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [selectedVenue, setSelectedVenue] = useState('All');
  const [selectedAssignedJudge, setSelectedAssignedJudge] = useState('All');

  const categoriesList = getCategoryFilterOptions(
    unifiedPrograms.flatMap((schedule) => {
      const categories = schedule.items?.category_codes;
      return Array.isArray(categories) ? categories : [categories];
    }),
  );

  const filteredSchedules = useMemo(() => {
    return unifiedPrograms.filter(schedule => {
      let matchesSearch = true;
      if (searchQuery.trim()) {
        const query = searchQuery.toLowerCase().trim();
        const matchNameEn = schedule.items?.item_name_en?.toLowerCase().includes(query);
        const matchNameMl = schedule.items?.item_name_ml?.toLowerCase().includes(query);
        const matchCode = schedule.items?.item_code?.toLowerCase().includes(query);
        matchesSearch = Boolean(matchNameEn || matchNameMl || matchCode);
      }
      
      let matchesCategory = true;
      if (selectedCategory !== 'All') {
        const codes = Array.isArray(schedule.items?.category_codes) 
          ? schedule.items.category_codes 
          : (schedule.items?.category_codes ? [schedule.items.category_codes] : []);
        
        const catShort = selectedCategory === 'SENIOR' ? 'SR' : (selectedCategory === 'JUNIOR' ? 'JR' : (selectedCategory === 'CAMPUS' ? 'CA' : (selectedCategory === 'GENERAL' ? 'GN' : selectedCategory)));
        const catLong = selectedCategory === 'SR' ? 'SENIOR' : (selectedCategory === 'JR' ? 'JUNIOR' : (selectedCategory === 'CA' ? 'CAMPUS' : (selectedCategory === 'GN' ? 'GENERAL' : selectedCategory)));

        matchesCategory = codes.includes(selectedCategory) || codes.includes(catShort) || codes.includes(catLong);
      }
      
      let matchesVenue = true;
      if (selectedVenue === '__unscheduled__') {
        matchesVenue = schedule.is_unscheduled || !schedule.venue_id;
      } else if (selectedVenue !== 'All') {
        matchesVenue = schedule.venue_id === selectedVenue || schedule.venues?.id === selectedVenue;
      }

      let matchesJudge = true;
      if (selectedAssignedJudge !== 'All') {
        matchesJudge = schedule.assigned_judge_ids?.includes(selectedAssignedJudge);
      }

      return matchesSearch && matchesCategory && matchesVenue && matchesJudge;
    });
  }, [unifiedPrograms, searchQuery, selectedCategory, selectedVenue, selectedAssignedJudge]);

  const eligibleJudgeSchedules = useMemo(
    () => unifiedPrograms.filter(isEligibleJudgeSchedule),
    [unifiedPrograms],
  );

  const modalFilteredSchedules = useMemo(() => {
    const query = eventSearchQuery.toLowerCase().trim();
    const list = query
      ? eligibleJudgeSchedules.filter(s => {
          const nameEn = s.items?.item_name_en?.toLowerCase() || '';
          const nameMl = s.items?.item_name_ml?.toLowerCase() || '';
          const code = s.items?.item_code?.toLowerCase() || '';
          return nameEn.includes(query) || nameMl.includes(query) || code.includes(query);
        })
      : eligibleJudgeSchedules;
    // Show programs where the selected judge is already assigned first, followed by all other uploaded programs
    const judgeId = selectedJudgeForToken?.id;
    if (!judgeId) return list;
    return [...list].sort((a, b) => {
      const aAssigned = a.assigned_judge_ids?.includes(judgeId) ? 0 : 1;
      const bAssigned = b.assigned_judge_ids?.includes(judgeId) ? 0 : 1;
      return aAssigned - bAssigned;
    });
  }, [eligibleJudgeSchedules, eventSearchQuery, selectedJudgeForToken?.id]);

  const selectedScheduleIsEligible = eligibleJudgeSchedules.some((schedule: any) => schedule.id === selectedScheduleId);
  const selectedSchedule = unifiedPrograms.find((schedule) => schedule.id === selectedScheduleId);
  const selectedScheduleCompleted = !isUnscheduledJudgeProgram(selectedSchedule) && normalizeScheduleLifecycleStatus(selectedSchedule?.status) === 'completed';
  const selectedMarksCompleted = workflowStatusBySchedule[selectedScheduleId]?.marks_completed === true;

  const filteredJudgesForPanel = useMemo(() => {
    if (!panelJudgeSearchQuery.trim()) return judges as any[];
    const query = panelJudgeSearchQuery.toLowerCase().trim();
    return (judges as any[]).filter(j => 
      j.name?.toLowerCase().includes(query) ||
      j.phone?.includes(query) ||
      (Array.isArray(j.specialization) && j.specialization.some((s: string) => s.toLowerCase().includes(query)))
    );
  }, [judges, panelJudgeSearchQuery]);

  const openPanelEditModal = (schedule: any) => {
    setSelectedScheduleForPanel(schedule);
    setSelectedJudgeIdsForPanel(
      Array.isArray(schedule.assigned_judge_ids)
        ? schedule.assigned_judge_ids
        : []
    );
    setPanelJudgeSearchQuery('');
    setPanelErrorMessage(null);
    setIsPanelEditModalOpen(true);
  };

  const handleToggleJudgeForPanel = (judgeId: string) => {
    setPanelErrorMessage(null);
    setSelectedJudgeIdsForPanel(prev => {
      if (prev.includes(judgeId)) {
        return prev.filter(id => id !== judgeId);
      }

      const capacity = selectedScheduleForPanel?.expected_judge_count || 3;
      if (prev.length >= capacity) {
        setPanelErrorMessage(
          `Panel is full. This event requires only ${capacity} judge(s).`
        );
        return prev;
      }

      return [...prev, judgeId];
    });
  };

  const ensureRealScheduleId = async (program: any): Promise<string> => {
    if (!program) throw new Error('Program details are missing.');
    if (!isUnscheduledJudgeProgram(program)) {
      return String(program.id);
    }
    const { data, error } = await apiClient.rpc('ensure_program_schedule', {
      p_festival_id: activeFestival?.id ?? program.festival_id ?? null,
      p_item_id: program.item_id,
      p_expected_judge_count: program.expected_judge_count || 3,
    });
    if (error || !data?.id) {
      throw new Error(error?.message || 'Could not prepare schedule for this program.');
    }
    await queryClient.invalidateQueries({ queryKey: ['schedules'] });
    return String(data.id);
  };

  const handleSavePanel = async () => {
    if (!selectedScheduleForPanel) return;
    const capacity = selectedScheduleForPanel.expected_judge_count || 3;
    if (selectedJudgeIdsForPanel.length > capacity) {
      setPanelErrorMessage(
        `Remove ${selectedJudgeIdsForPanel.length - capacity} extra judge(s) before saving.`
      );
      return;
    }

    try {
      const realScheduleId = await ensureRealScheduleId(selectedScheduleForPanel);
      await assignJudges.mutateAsync({
        scheduleId: realScheduleId,
        judgeIds: selectedJudgeIdsForPanel
      });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['schedules'] }),
        fetchJudgeManagementData(),
      ]);
      setIsPanelEditModalOpen(false);
      setActionFeedback({
        tone: 'ok',
        text: `Judge panel saved for ${selectedScheduleForPanel.items?.item_name_en || selectedScheduleForPanel.items?.item_name_ml || 'program'}.`,
      });
    } catch (e: any) {
      setPanelErrorMessage(e.message || 'Failed to update panel');
    }
  };

  const handleQuickRemoveJudge = (schedule: any, judgeIdToRemove: string) => {
    const judge = judges.find((item: any) => item.id === judgeIdToRemove);
    const eventName = schedule.items?.item_name_en || schedule.items?.item_name_ml || 'this event';
    const confirmationMessage =
      `Remove ${judge?.name || 'this judge'} from "${eventName}"? `
      + 'Any active access code for this event will be revoked.';

    const performRemoval = async (force = false): Promise<void> => {
      setConfirmState((prev) => (prev ? { ...prev, busy: true, error: null } : prev));
      try {
        await removeJudgeFromSchedule.mutateAsync({
          scheduleId: schedule.id,
          judgeId: judgeIdToRemove,
          force,
        });
        await fetchJudgeManagementData();
        setConfirmState(null);
        setActionFeedback({
          tone: 'ok',
          text: `Removed ${judge?.name || 'judge'} from "${eventName}".`,
        });
      } catch (e: any) {
        const message = e?.message || 'Failed to remove judge.';
        if (!force && message.includes('FINAL_MARKS_CONFIRMATION_REQUIRED')) {
          const strictWarning =
            `${judge?.name || 'This judge'} has already submitted final marks for "${eventName}". `
            + 'Removing the judge will keep those marks in audit history but exclude them from result calculations. Continue?';
          setConfirmState({
            title: 'Final Marks Already Submitted',
            message: strictWarning,
            confirmLabel: 'Remove Anyway',
            onConfirm: () => performRemoval(true),
          });
          return;
        }
        setConfirmState((prev) => (prev ? { ...prev, busy: false, error: message } : prev));
      }
    };

    setConfirmState({
      title: 'Remove Judge from Event',
      message: confirmationMessage,
      confirmLabel: 'Remove Judge',
      onConfirm: () => performRemoval(false),
    });
  };

  const handleSave = async () => {
    if (!form.name.trim()) {
      setActionFeedback({ tone: 'err', text: 'Judge name is required.' });
      return;
    }
    try {
      await createJudge.mutateAsync({
        name: form.name.trim(),
        phone: form.phone.trim() || undefined,
        specialization: form.specialization
          ? form.specialization.split(',').map(s => s.trim()).filter(Boolean)
          : [],
      });
      const addedName = form.name.trim();
      setForm({ name: '', phone: '', specialization: '' });
      setIsAddModalOpen(false);
      setActionFeedback({ tone: 'ok', text: `Judge "${addedName}" added to directory.` });
    } catch (e: any) {
      setActionFeedback({ tone: 'err', text: e?.message || 'Failed to add judge.' });
    }
  };

  const handleDelete = (id: string, name: string) => {
    const message =
      `Delete "${name}" permanently? Any unused access codes and event assignments will be cleared. Judges who have already submitted marks cannot be deleted.`;

    setConfirmState({
      title: 'Delete Judge',
      message,
      confirmLabel: 'Delete Judge',
      onConfirm: async () => {
        setDeletingJudgeId(id);
        setConfirmState((prev) => (prev ? { ...prev, busy: true, error: null } : prev));
        try {
          await deleteJudge.mutateAsync(id);
          await fetchJudgeManagementData();
          setConfirmState(null);
          setActionFeedback({ tone: 'ok', text: `Judge "${name}" deleted successfully.` });
        } catch (deleteError: any) {
          const errorText = deleteError?.message || 'Failed to delete judge.';
          setConfirmState((prev) => (prev ? { ...prev, busy: false, error: errorText } : prev));
        } finally {
          setDeletingJudgeId(null);
        }
      },
    });
  };

  const openTokenModal = (judge: any, scheduleId: string = '') => {
    setIsGenerating(false);
    setErrorMessage(null);
    setPrintError(null);
    setSelectedJudgeForToken(judge);
    const existingToken = scheduleId
      ? allTokens.find(
          (token: any) => token.judge_id === judge.id && token.schedule_id === scheduleId
        )
      : null;
    const requestedSchedule = scheduleId
      ? unifiedPrograms.find((schedule) => schedule.id === scheduleId)
      : null;
    setGeneratedToken(existingToken?.token ?? null);
    setSelectedScheduleId(existingToken || isEligibleJudgeSchedule(requestedSchedule) ? scheduleId : '');
    setEventSearchQuery('');
    setIsTokenModalOpen(true);
    fetchJudgeManagementData();
  };

  const handlePrintEvaluationSheet = async () => {
    if (
      Platform.OS !== 'web'
      || !generatedToken
      || isPrintBlocked
    ) return;

    // Open synchronously from the user's click so the browser does not block
    // the print document as an unsolicited popup.
    const printWindow = window.open('', '_blank');
    if (!printWindow) {
      setPrintError('Allow pop-ups for this site, then try printing again.');
      return;
    }

    setIsPreparingPrint(true);
    setPrintError(null);
    try {
      const qrElement = document.querySelector('#evaluation-sheet-qr svg') as SVGSVGElement | null;
      const logoElement = document.querySelector('#evaluation-sheet-logo img') as HTMLImageElement | null;
      if (!qrElement || !logoElement?.src) {
        throw new Error('The evaluation sheet logo or QR code is not ready. Please wait a moment and try again.');
      }

      const qrCopy = qrElement.cloneNode(true) as SVGSVGElement;
      qrCopy.querySelectorAll('script, foreignObject').forEach((element) => element.remove());
      Array.from(qrCopy.querySelectorAll('*')).forEach((element) => {
        Array.from(element.attributes).forEach((attribute) => {
          if (/^on/i.test(attribute.name) || /javascript:/i.test(attribute.value)) {
            element.removeAttribute(attribute.name);
          }
        });
      });

      const selectedSchedule = (schedules as any[])?.find((schedule) => schedule.id === selectedScheduleId);
      const category = selectedSchedule?.items?.category
        || (Array.isArray(selectedSchedule?.items?.category_codes)
          ? selectedSchedule.items.category_codes.join(', ')
          : selectedSchedule?.items?.category_codes)
        || '-';
      const rows = Array.from({ length: printRowCount }, (_, index) => ({
        serialNumber: index + 1,
        codeLetter: codeLetterAt(index),
      }));
      const printDocument = buildJudgeEvaluationSheetPrintDocument({
        eventName: selectedSchedule?.items?.item_name_ml || selectedSchedule?.items?.item_name_en || 'Competition',
        category: String(category),
        accessCode: generatedToken,
        logoUrl: logoElement.currentSrc || logoElement.src,
        qrSvg: qrCopy.outerHTML,
        rows,
      });

      printWindow.document.open();
      printWindow.document.write(printDocument);
      printWindow.document.close();

      await Promise.all([
        printWindow.document.fonts?.ready ?? Promise.resolve(),
        ...Array.from(printWindow.document.images).map((image) => image.complete
          ? Promise.resolve()
          : new Promise<void>((resolve) => {
              image.addEventListener('load', () => resolve(), { once: true });
              image.addEventListener('error', () => resolve(), { once: true });
            })),
      ]);
      const logoReady = printWindow.document.querySelector('img') as HTMLImageElement | null;
      if (!logoReady || logoReady.naturalWidth === 0) {
        throw new Error('The logo could not be loaded into the evaluation sheet. Please try again.');
      }

      printWindow.focus();
      printWindow.print();
    } catch (error: any) {
      printWindow.close();
      setPrintError(error?.message || 'Could not prepare the evaluation sheet. Please try again.');
    } finally {
      setIsPreparingPrint(false);
    }
  };

  const handleGenerateToken = async (forceRefresh: boolean = false) => {
    setErrorMessage(null);
    if (!selectedScheduleId) {
      setErrorMessage('Please select an event for this judge.');
      return;
    }
    if (!forceRefresh && !selectedScheduleIsEligible) {
      setErrorMessage('Please select a scheduled, started, or completed event.');
      return;
    }
    if (!selectedJudgeForToken?.id) {
      setErrorMessage('No judge selected. Please try again.');
      return;
    }
    if (!tenant_id) {
      setErrorMessage('Session error: tenant_id is missing.');
      return;
    }

    setIsGenerating(true);
    try {
      const targetProgram = unifiedPrograms.find((p) => p.id === selectedScheduleId);
      let realScheduleId = selectedScheduleId;
      if (targetProgram && isUnscheduledJudgeProgram(targetProgram)) {
        realScheduleId = await ensureRealScheduleId(targetProgram);
        setSelectedScheduleId(realScheduleId);
      }

      // If this judge is not yet assigned to the selected program, auto-assign them first
      const currentAssignedIds = Array.isArray(targetProgram?.assigned_judge_ids)
        ? targetProgram.assigned_judge_ids
        : [];
      if (!currentAssignedIds.includes(selectedJudgeForToken.id)) {
        const capacity = targetProgram?.expected_judge_count || 3;
        if (currentAssignedIds.length >= capacity) {
          throw new Error(`Judge panel is already full (${capacity}/${capacity}). Remove an existing judge in Assignments & Codes first.`);
        }
        await assignJudges.mutateAsync({
          scheduleId: realScheduleId,
          judgeIds: [...currentAssignedIds, selectedJudgeForToken.id],
        });
      }

      const result = await Promise.race([
        judgeTokenService.generateToken({
          judgeId: selectedJudgeForToken.id,
          scheduleId: realScheduleId,
          tenantId: tenant_id,
          createdBy: user?.id ?? '',
          forceRefresh,
        }),
        new Promise<never>((_, reject) => {
          setTimeout(
            () => reject(new Error('The server took too long to regenerate the code. Please try again.')),
            15000,
          );
        }),
      ]);

      const tokenString = typeof result === 'string' ? result : result?.token;
      if (!tokenString) {
        setErrorMessage('Token was not returned from server.');
        return;
      }
      
      setGeneratedToken(tokenString);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['schedules'] }),
        fetchJudgeManagementData(),
      ]);
    } catch (e: any) {
      setErrorMessage(e.message ?? 'Unknown error occurred.');
    } finally {
      setIsGenerating(false);
    }
  };

  const copyToken = () => {
    if (generatedToken) {
      Clipboard.setString(generatedToken);
      Alert.alert('Copied!', 'Access code copied to clipboard.');
    }
  };

  const shareToken = () => {
    if (!generatedToken || !selectedJudgeForToken) return;

    const schedule = schedules?.find((s: any) => s.id === selectedScheduleId);
    const portalUrl = getCurrentOriginAppUrl(`/judge?code=${encodeURIComponent(generatedToken)}`);
    if (!portalUrl) {
      setErrorMessage('The Judge Portal link is unavailable. Please open the portal from a secure app URL.');
      return;
    }

    const message = `السلام عليكم ${selectedJudgeForToken.name},\n\nOpen this Judge Portal link for "${schedule?.items?.item_name_ml ?? 'the event'}":\n${portalUrl}\n\nYour one-time access code is included in the link, so you do not need to type it. Tap “Enter Portal” to continue. The code expires after one use.`;
    let judgePhone = String(selectedJudgeForToken.phone ?? '').replace(/\D/g, '');
    if (judgePhone.length === 10) judgePhone = `91${judgePhone}`;
    const whatsappRecipient = judgePhone ? `/${judgePhone}` : '/';
    const whatsappUrl = `https://wa.me${whatsappRecipient}?text=${encodeURIComponent(message)}`;
    setErrorMessage(null);

    if (Platform.OS === 'web') {
      const opened = window.open(whatsappUrl, '_blank');
      if (!opened) {
        setErrorMessage('Allow pop-ups to open WhatsApp.');
        return;
      }
      opened.opener = null;
      return;
    }

    void Linking.openURL(whatsappUrl).catch((error: any) => {
      setErrorMessage(error?.message || 'Unable to open WhatsApp.');
    });
  };

  return (
    <>
    <View className="flex-1 bg-ssf-bg print:hidden">
      <View className="bg-core-surface-white border-b border-ui-border px-5 py-4">
        <View className="flex-row flex-wrap items-center justify-between gap-3">
          <View className="flex-row items-center">
            <TouchableOpacity
              onPress={() => router.canGoBack() ? router.back() : router.replace('/(admin)/schedule' as any)}
              className="mr-3 h-9 w-9 bg-core-surface-white border border-ui-border rounded-lg items-center justify-center"
              accessibilityRole="button"
              accessibilityLabel="Back to schedule"
            >
              <ArrowLeft size={18} color={coreColor("#334155", 'text')} />
            </TouchableOpacity>
            <View>
              <Text className={`${width < 768 ? 'text-2xl' : 'text-3xl'} font-poppins-black text-ui-text`}>Judge Panel</Text>
              <Text className="font-poppins text-sm text-ui-text-muted mt-0.5">
                {judges.length} judge{judges.length !== 1 ? 's' : ''} registered
              </Text>
            </View>
          </View>
          <View className="flex-row flex-wrap items-center justify-end gap-2">
            <TouchableOpacity
              onPress={() => router.push('/(admin)/judges/approvals' as any)}
              className="h-9 flex-row items-center bg-core-surface-white px-3 rounded-lg border border-ui-border"
              accessibilityRole="button"
              accessibilityLabel={`Open approvals${pendingTokens.length ? `, ${pendingTokens.length} pending` : ''}`}
            >
              <ClipboardCheck size={15} color={coreColor("#0F766E", 'primaryText')} />
              <Text className="font-poppins-bold text-core-primary-text-teal-700 text-xs ml-2">Approvals</Text>
              {pendingTokens.length > 0 && (
                <View className="ml-2 min-w-5 h-5 px-1 rounded-full bg-core-danger-action-red-500 items-center justify-center">
                  <Text className="font-poppins-bold text-core-on-primary-white text-[10px]">
                    {pendingTokens.length > 99 ? '99+' : pendingTokens.length}
                  </Text>
                </View>
              )}
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => router.push('/(admin)/judges/audit' as any)}
              className="h-9 flex-row items-center bg-core-surface-white px-3 rounded-lg border border-ui-border"
              accessibilityRole="button"
              accessibilityLabel="Open judge audit log"
            >
              <Activity size={15} color={coreColor("#B45309", 'warning')} />
              <Text className="font-poppins-bold text-core-warning-amber-700 text-xs ml-2">Audit Log</Text>
            </TouchableOpacity>
            {activeTab === 'judges' && (
              <TouchableOpacity
                onPress={() => setIsAddModalOpen(true)}
                className="h-9 flex-row items-center bg-button-primary px-3 rounded-lg"
                accessibilityLabel="Add judge"
              >
                <Plus size={15} color={ui.colors.buttonForeground} />
                <Text className="font-poppins-bold text-button-foreground text-xs ml-1.5">Add Judge</Text>
              </TouchableOpacity>
            )}
          </View>
        </View>
        <View className="mt-4 border-b border-ui-border">
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ flexGrow: 1 }}>
            <View className="flex-row">
              <TouchableOpacity
                onPress={() => setActiveTab('judges')}
                className={`min-h-10 justify-center px-4 pb-2 border-b-2 ${activeTab === 'judges' ? 'border-button-border' : 'border-transparent'}`}
                accessibilityRole="tab"
                accessibilityLabel="Judges Directory"
                accessibilityState={{ selected: activeTab === 'judges' }}
              >
                <Text numberOfLines={1} className={`font-poppins-bold text-xs ${activeTab === 'judges' ? 'text-core-primary-text-teal-700' : 'text-ui-text-muted'}`}>Judges Directory</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => setActiveTab('assignments')}
                className={`min-h-10 justify-center px-4 pb-2 border-b-2 ${activeTab === 'assignments' ? 'border-button-border' : 'border-transparent'}`}
                accessibilityRole="tab"
                accessibilityLabel="Assignments and Codes"
                accessibilityState={{ selected: activeTab === 'assignments' }}
              >
                <Text numberOfLines={1} className={`font-poppins-bold text-xs ${activeTab === 'assignments' ? 'text-core-primary-text-teal-700' : 'text-ui-text-muted'}`}>Assignments &amp; Codes</Text>
              </TouchableOpacity>
            </View>
          </ScrollView>
        </View>
      </View>

      <ScrollView className="flex-1 px-4 pt-4" contentContainerStyle={{ paddingBottom: 112 }}>
        {actionFeedback && (
          <View
            className={`mb-4 flex-row items-center justify-between gap-2 rounded-xl border p-3.5 ${
              actionFeedback.tone === 'ok'
                ? 'border-core-success-soft-emerald-200 bg-core-success-soft-emerald-50'
                : 'border-core-danger-red-200 bg-core-danger-red-50'
            }`}
          >
            <Text className="flex-1 font-poppins text-xs text-ui-text">{actionFeedback.text}</Text>
            <TouchableOpacity onPress={() => setActionFeedback(null)} className="p-1">
              <X size={14} color={ui.colors.textMuted} />
            </TouchableOpacity>
          </View>
        )}
        {pendingTokens.length > 0 && (
          <View className="mb-6 p-4 rounded-2xl bg-core-warning-action-yellow-400/10 border border-core-warning-yellow-400/30">
            <View className="flex-row items-center mb-3">
              <Activity size={20} color={coreColor("#F59E0B", 'warning')} />
              <Text className="font-poppins-black text-core-warning-yellow-600 ml-2 text-base">Pending Login Requests ({pendingTokens.length})</Text>
            </View>
            <View className="gap-y-3">
              {pendingTokens.map(token => {
                const j = judges.find((x: any) => x.id === token.judge_id);
                const s = schedules?.find((x: any) => x.id === token.schedule_id);
                return (
                  <View key={token.id} className="bg-core-surface-white p-3 rounded-xl border border-core-border-gray-100 flex-row items-center justify-between shadow-sm">
                    <View className="flex-1" style={{ minWidth: 0 }}>
                      <Text className="font-poppins-bold text-ssf-text">{j?.name || 'Unknown Judge'}</Text>
                      <Text className="font-poppins text-xs text-ssf-text-muted mt-0.5">
                        {s?.items?.item_name_en || 'Unknown Event'} - Code: {token.token}
                      </Text>
                      <Text className="font-poppins text-[10px] text-core-text-muted-gray-400 mt-1">
                        {new Date(token.created_at).toLocaleTimeString()}
                      </Text>
                    </View>
                  <View className="flex-row items-center gap-x-2">
                    <TouchableOpacity
                      onPress={() => handleRejectToken(token.id)}
                      className="p-2 bg-core-danger-soft-red-100 rounded-lg"
                      accessibilityRole="button"
                      accessibilityLabel={`Reject login request from ${j?.name || 'judge'}`}
                    >
                      <X size={16} color={coreColor("#DC2626", 'danger')} />
                    </TouchableOpacity>
                    <TouchableOpacity
                      onPress={() => handleApproveToken(token.id)}
                      className="px-3 py-2 bg-button-primary rounded-lg flex-row items-center"
                      accessibilityRole="button"
                      accessibilityLabel={`Approve login request from ${j?.name || 'judge'}`}
                    >
                      <UserCheck size={14} color={ui.colors.buttonForeground} />
                      <Text className="font-poppins-bold text-button-foreground text-xs ml-1">Approve</Text>
                    </TouchableOpacity>
                  </View>
                </View>
                );
              })}
            </View>
          </View>
        )}
        {isLoadingJudges ? (
          <SsfTableSkeleton rows={7} columns={4} compact={isCompactLayout} />
        ) : activeTab === 'judges' ? (
          /* ================= JUDGES DIRECTORY ================= */
          judges.length === 0 ? (
            <SsfCard className="items-center py-10">
              <UserCheck size={48} color={ui.colors.border} />
              <Text className="font-poppins-bold text-ssf-text-muted mt-3">No judges added yet</Text>
              <Text className="font-poppins text-ssf-text-muted text-sm text-center mt-1">
                Add judges who will evaluate participants
              </Text>
            </SsfCard>
          ) : (
            <View onLayout={event => setCardsWidth(event.nativeEvent.layout.width)} style={{ width: '100%', flexDirection: 'row', flexWrap: 'wrap', gap: PORTAL_CARD_GAP, paddingBottom: 24 }}>
              {judges.map((judge: any, index: number) => {
                const judgeTokens = allTokens.filter((token: any) => token.judge_id === judge.id);
                const latestToken = judgeTokens[0];
                const accent = getPortalCardAccent(index);
                return (
                  <SsfCard key={judge.id} className="p-3" style={{
                    width: cardWidth,
                    backgroundColor: accent.backgroundColor,
                    borderColor: accent.borderColor,
                  }}>
                    <View className="flex-row items-start gap-x-2.5">
                      <View className="h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-core-surface-white">
                        <Text className="font-poppins-black text-sm" style={{ color: accent.icon }}>{judge.name?.charAt(0)?.toUpperCase() ?? '?'}</Text>
                      </View>
                      <View className="flex-1" style={{ minWidth: 0 }}>
                        <Text numberOfLines={2} className="font-poppins-bold text-sm text-ui-text">{judge.name}</Text>
                        {judgeTokens.length > 0 && (
                          <View className="mt-2 self-start rounded-full border border-white/80 bg-core-surface-white px-2.5 py-1">
                            <Text className="font-poppins-bold text-[10px] text-ui-text">
                              {judgeTokens.length} active code{judgeTokens.length !== 1 ? 's' : ''}
                            </Text>
                          </View>
                        )}
                      </View>
                    </View>

                    <View className="mt-3 gap-y-1 border-t pt-2.5" style={{ borderColor: accent.borderColor }}>
                      <View className="flex-row items-center">
                        {judge.phone && <Phone size={12} color={ui.colors.textMuted} />}
                        <Text numberOfLines={1} className="ml-1.5 font-poppins text-[11px] text-ui-text-muted">{judge.phone || '—'}</Text>
                      </View>
                      <Text className="font-poppins text-[11px] text-ui-text-muted" style={{ overflowWrap: 'anywhere' } as any}>
                        {Array.isArray(judge.specialization) && judge.specialization.length
                          ? judge.specialization.join(', ')
                          : '—'}
                      </Text>
                    </View>

                    <View className="mt-3 flex-row items-center gap-x-2">
                      <TouchableOpacity
                        onPress={() => openTokenModal(judge, latestToken?.schedule_id || '')}
                        className="h-11 flex-1 flex-row items-center justify-center rounded-lg px-2"
                        style={{ backgroundColor: ui.colors.buttonPrimary }}
                        accessibilityRole="button"
                        accessibilityLabel={latestToken ? `View active access code for ${judge.name}` : `Generate access code for ${judge.name} in an assigned event`}
                      >
                        {latestToken ? <Copy size={15} color={ui.colors.buttonForeground} /> : <Key size={15} color={ui.colors.buttonForeground} />}
                        <Text numberOfLines={1} className="ml-1.5 font-poppins-bold text-xs" style={{ color: ui.colors.buttonForeground }}>
                          {latestToken ? 'View / Copy Code' : 'Generate Code'}
                        </Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        onPress={() => handleDelete(judge.id, judge.name)}
                        className="h-11 flex-row items-center justify-center rounded-lg border border-core-danger-soft-red-200 bg-core-surface-white px-3"
                        disabled={deletingJudgeId === judge.id}
                        accessibilityRole="button"
                        accessibilityLabel={`Delete judge ${judge.name}`}
                        accessibilityState={{ disabled: deletingJudgeId === judge.id, busy: deletingJudgeId === judge.id }}
                      >
                        {deletingJudgeId === judge.id ? (
                          <ActivityIndicator size="small" color={coreColor('#EF4444', 'danger')} />
                        ) : (
                          <>
                            <Trash2 size={14} color={coreColor('#EF4444', 'danger')} />
                            <Text className="ml-1.5 font-poppins-bold text-xs text-core-danger-red-600">Delete</Text>
                          </>
                        )}
                      </TouchableOpacity>
                    </View>
                  </SsfCard>
                );
              })}
            </View>
          )
        ) : (
          /* ================= ASSIGNMENTS TABLE ================= */
          <View className="mb-24">
            {/* Filters */}
            <View className="flex-row flex-wrap items-center gap-2 mb-4 bg-core-surface-white p-3 rounded-xl border border-ui-border">
              <View
                className="flex-row items-center bg-core-surface-white rounded-lg px-3 h-10 border border-ui-border flex-1"
                style={isCompactLayout ? { width: '100%', flexBasis: '100%', minWidth: 0 } : { minWidth: 260 }}
              >
                <Search size={16} color={coreColor("#9CA3AF", 'textMuted')} />
                <TextInput
                  className="flex-1 ml-2 font-poppins text-sm text-ssf-text h-full outline-none"
                  placeholder="Search by Item Name or Code..."
                  value={searchQuery}
                  onChangeText={setSearchQuery}
                  accessibilityLabel="Search events by name or code"
                />
              </View>
              
              <SsfSelectMenu
                value={selectedCategory}
                onValueChange={setSelectedCategory}
                accessibilityLabel="Filter assignments by category"
                width={145}
                compact
                active={selectedCategory !== 'All'}
                options={categoriesList.map((value) => ({
                  label: value === 'All' ? 'Category: All' : value,
                  value,
                }))}
              />
              <SsfSelectMenu
                value={selectedVenue}
                onValueChange={setSelectedVenue}
                accessibilityLabel="Filter assignments by venue"
                searchable
                searchPlaceholder="Search venue..."
                width={165}
                compact
                active={selectedVenue !== 'All'}
                options={[
                  { label: 'Venue: All', value: 'All' },
                  { label: 'Unscheduled (No Venue)', value: '__unscheduled__' },
                  ...(venues as any[]).map((venue) => ({ label: venue.name, value: venue.id })),
                ]}
              />
              <SsfSelectMenu
                value={selectedAssignedJudge}
                onValueChange={setSelectedAssignedJudge}
                accessibilityLabel="Filter assignments by judge"
                searchable
                searchPlaceholder="Search judge..."
                width={175}
                compact
                active={selectedAssignedJudge !== 'All'}
                options={[
                  { label: 'Judge: All', value: 'All' },
                  ...(judges as any[]).map((judge) => ({ label: judge.name, value: judge.id })),
                ]}
              />
              <View className="h-9 px-3 rounded-lg bg-ui-muted items-center justify-center">
                <Text className="font-poppins-bold text-[10px] text-ui-text-muted">{filteredSchedules.length} results</Text>
              </View>
            </View>

            {filteredSchedules.length === 0 ? (
              <View className="items-center py-10 bg-core-surface-white rounded-xl border border-core-border-gray-100">
                <ListFilter size={40} color={ui.colors.border} />
                <Text className="font-poppins text-ssf-text-muted mt-3">No assignments match your filters.</Text>
              </View>
            ) : isCompactLayout ? (
              /* Phone and tablet cards layout */
              <View className="gap-y-3">
                {filteredSchedules.map(schedule => (
                  <SsfCard key={schedule.id} className="p-4">
                    <View className="flex-row justify-between items-start mb-2">
                      <View className="flex-1">
                        <Text className="font-poppins-bold text-ssf-text text-base">
                          {schedule.items?.item_name_en}
                          {schedule.items?.item_code ? ` (${schedule.items.item_code})` : ''}
                        </Text>
                        {schedule.items?.item_name_ml && <Text className="font-poppins text-xs text-ssf-text-muted">{schedule.items.item_name_ml}</Text>}
                        {schedule.items?.category_codes && (
                          <Text className="font-poppins text-[10px] text-ui-primary-text mt-1">{(schedule.items.category_codes as string[]).join(', ')}</Text>
                        )}
                      </View>
                      <View className={`px-2 py-0.5 rounded-full ${schedule.is_unscheduled ? 'bg-core-warning-soft-amber-100' : 'bg-core-info-soft-blue-100'}`}>
                        <Text className={`font-poppins-bold text-[10px] ${schedule.is_unscheduled ? 'text-core-warning-amber-700' : 'text-core-info-blue-700'}`}>
                          {schedule.venues?.name || (schedule.is_unscheduled ? 'Unscheduled' : 'No Venue')}
                        </Text>
                      </View>
                    </View>

                    {(() => {
                      const required = schedule.expected_judge_count || 3;
                      const assigned = schedule.assigned_judge_ids?.length || 0;
                      const difference = required - assigned;
                      return (
                        <View className="flex-row flex-wrap items-center gap-2 border-t border-core-border-gray-100 pt-2 mt-2 mb-2">
                          <Text className="font-poppins-bold text-sm text-ssf-text">
                            Assigned Judges: {assigned} / {required}
                          </Text>
                          <View className={`px-2 py-0.5 rounded-full ${
                            difference > 0 ? 'bg-core-warning-soft-amber-100' : difference === 0 ? 'bg-core-success-soft-green-100' : 'bg-core-danger-soft-red-100'
                          }`}>
                            <Text className={`font-poppins-bold text-[10px] ${
                              difference > 0 ? 'text-core-warning-amber-700' : difference === 0 ? 'text-core-success-green-700' : 'text-core-danger-red-700'
                            }`}>
                              {difference > 0
                                ? `${difference} Remaining`
                                : difference === 0
                                  ? 'Panel Full'
                                  : `${Math.abs(difference)} Extra — Remove Required`}
                            </Text>
                          </View>
                        </View>
                      );
                    })()}
                    {schedule.assigned_judge_ids && schedule.assigned_judge_ids.length > 0 ? (
                      <View className="gap-y-2">
                        {schedule.assigned_judge_ids.map((jid: string) => {
                          const j = judges.find((x: any) => x.id === jid);
                          if (!j) return null;
                          const existingToken = allTokens.find((t: any) => t.judge_id === jid && t.schedule_id === schedule.id);
                          return (
                            <View key={jid} className="flex-row justify-between items-center bg-core-surface-muted-gray-50 p-2 rounded-lg border border-core-border-gray-100">
                              <View className="flex-row items-center gap-x-2 flex-1 pr-2">
                                <View className="w-6 h-6 rounded-full bg-ssf-primary/20 items-center justify-center">
                                  <Text className="font-poppins-bold text-ui-primary-text text-[10px]">{j.name.charAt(0)}</Text>
                                </View>
                                <Text className="font-poppins text-xs text-ssf-text flex-1">{j.name}</Text>
                              </View>
                              <View className="flex-row items-center gap-x-1.5">
                                {existingToken ? (
                                  <>
                                    <View className="bg-core-surface-strong-gray-200 px-2.5 py-1 rounded-md">
                                      <Text className="font-poppins-bold text-core-text-gray-700 text-[10px]">Code: {existingToken.token}</Text>
                                    </View>
                                  <TouchableOpacity
                                    onPress={() => openTokenModal(j, schedule.id)}
                                    className="bg-core-danger-action-red-500 px-2.5 py-1 rounded-md"
                                    accessibilityRole="button"
                                    accessibilityLabel={`Regenerate access code for ${j.name}`}
                                  >
                                      <Text className="font-poppins-bold text-core-on-primary-white text-[10px]">Regenerate</Text>
                                    </TouchableOpacity>
                                  </>
                                ) : (
                                  <TouchableOpacity
                                    onPress={() => openTokenModal(j, schedule.id)}
                                    className="bg-button-primary px-2.5 py-1 rounded-md"
                                    accessibilityRole="button"
                                    accessibilityLabel={`Generate access code for ${j.name}`}
                                  >
                                    <Text className="font-poppins-bold text-button-foreground text-[10px]">Gen Code</Text>
                                  </TouchableOpacity>
                                )}
                                <TouchableOpacity
                                  onPress={() => handleQuickRemoveJudge(schedule, jid)}
                                  className="bg-core-danger-soft-red-50 p-1 rounded-md border border-core-danger-soft-red-100"
                                  accessibilityRole="button"
                                  accessibilityLabel={`Remove ${j.name} from this event`}
                                >
                                  <Trash2 size={13} color={coreColor("#EF4444", 'danger')} />
                                </TouchableOpacity>
                              </View>
                            </View>
                          );
                        })}
                      </View>
                    ) : (
                      <Text className="font-poppins text-xs text-core-text-muted-gray-400 italic mb-2">No judges assigned</Text>
                    )}
                    {schedule.venue_id ? (
                      <TouchableOpacity
                        accessibilityRole="button"
                        accessibilityLabel={`Open stage topic display link for ${schedule.venues?.name || 'stage'}`}
                        onPress={() => router.push(`/stage-management/display/${schedule.venue_id}` as any)}
                        className="mt-2 self-start rounded-lg border border-ui-border bg-core-surface-white px-3 py-2"
                      >
                        <Text className="font-poppins-bold text-xs text-ui-text">Stage display link & QR</Text>
                      </TouchableOpacity>
                    ) : null}
                    
                    <TouchableOpacity 
                      className="mt-3 flex-row items-center justify-center gap-x-1 border border-dashed border-core-border-gray-300 py-2 rounded-lg"
                      onPress={() => openPanelEditModal(schedule)}
                      accessibilityRole="button"
                      accessibilityLabel={`Manage judge panel for ${schedule.items?.item_name_en || 'event'}`}
                    >
                      <Users size={14} color={coreColor("#6B7280", 'text')} />
                      <Text className="font-poppins-bold text-xs text-core-text-muted-gray-500">Manage Panel in Event</Text>
                    </TouchableOpacity>
                  </SsfCard>
                ))}
              </View>
            ) : (
              <ScrollView horizontal showsHorizontalScrollIndicator contentContainerStyle={{ flexGrow: 1 }}>
              <View className="flex-1 bg-core-surface-white rounded-xl border border-ui-border overflow-hidden" style={{ minWidth: 980 }}>
                <View className="h-11 px-4 flex-row items-center bg-ui-muted border-b border-ui-border">
                  <Text style={{ width: 290 }} className="font-poppins-bold text-[10px] uppercase tracking-wider text-ui-text-muted">Event Details</Text>
                  <Text style={{ width: 170 }} className="font-poppins-bold text-[10px] uppercase tracking-wider text-ui-text-muted">Venue</Text>
                  <Text className="font-poppins-bold text-[10px] uppercase tracking-wider text-ui-text-muted flex-1">Assigned Judges & Codes</Text>
                </View>
                {filteredSchedules.map(schedule => (
                  <View key={schedule.id} className="flex-row px-4 py-4 border-b border-ui-border items-start bg-core-surface-white">
                    <View style={{ width: 290 }} className="pr-4">
                      <Text className="font-poppins-bold text-sm text-ui-text">
                        {schedule.items?.item_name_en} {schedule.items?.item_code ? `(${schedule.items.item_code})` : ''}
                      </Text>
                      {schedule.items?.item_name_ml && <Text className="font-poppins text-xs text-core-text-muted-gray-500">{schedule.items.item_name_ml}</Text>}
                      {schedule.items?.category_codes && (
                        <Text className="font-poppins text-[10px] text-ui-primary-text mt-1">{(schedule.items.category_codes as string[]).join(', ')}</Text>
                      )}
                      {(() => {
                        const required = schedule.expected_judge_count || 3;
                        const assigned = schedule.assigned_judge_ids?.length || 0;
                        const difference = required - assigned;
                        return (
                          <View className="flex-row flex-wrap items-center gap-1.5 mt-2">
                            <Text className="font-poppins-bold text-[10px] text-ui-text-muted">
                              Judges: {assigned}/{required}
                            </Text>
                            <View className={`px-2 py-0.5 rounded-full ${
                              difference > 0 ? 'bg-core-warning-soft-amber-100' : difference === 0 ? 'bg-core-success-soft-green-100' : 'bg-core-danger-soft-red-100'
                            }`}>
                              <Text className={`font-poppins-bold text-[9px] ${
                                difference > 0 ? 'text-core-warning-amber-700' : difference === 0 ? 'text-core-success-green-700' : 'text-core-danger-red-700'
                              }`}>
                                {difference > 0
                                  ? `${difference} Remaining`
                                  : difference === 0
                                    ? 'Panel Full'
                                    : `${Math.abs(difference)} Extra`}
                              </Text>
                            </View>
                          </View>
                        );
                      })()}
                    </View>
                    <View style={{ width: 170 }} className="justify-center pr-4">
                      <View className={`self-start px-2.5 py-1 rounded-lg border ${schedule.is_unscheduled ? 'bg-core-warning-soft-amber-50 border-core-warning-soft-amber-200' : 'bg-core-info-soft-blue-50 border-core-info-soft-blue-100'}`}>
                        <Text className={`font-poppins text-[10px] ${schedule.is_unscheduled ? 'text-core-warning-amber-700' : 'text-core-info-blue-700'}`} numberOfLines={1}>
                          {schedule.venues?.name || (schedule.is_unscheduled ? 'Unscheduled' : 'No Venue')}
                        </Text>
                      </View>
                      {schedule.venue_id ? (
                        <TouchableOpacity
                          accessibilityRole="button"
                          accessibilityLabel={`Open stage topic display link for ${schedule.venues?.name || 'stage'}`}
                          onPress={() => router.push(`/stage-management/display/${schedule.venue_id}` as any)}
                          className="mt-2 self-start rounded-lg border border-ui-border bg-core-surface-white px-2 py-1.5"
                        >
                          <Text className="font-poppins-bold text-[10px] text-ui-text">Stage display & QR</Text>
                        </TouchableOpacity>
                      ) : null}
                    </View>
                    <View className="flex-1 gap-y-2">
                      {schedule.assigned_judge_ids && schedule.assigned_judge_ids.length > 0 ? (
                        schedule.assigned_judge_ids.map((jid: string) => {
                          const j = judges.find((x: any) => x.id === jid);
                          if (!j) return null;
                          const existingToken = allTokens.find((t: any) => t.judge_id === jid && t.schedule_id === schedule.id);
                          return (
                            <View key={jid} className="min-h-11 flex-row justify-between items-center bg-ui-muted px-3 rounded-lg border border-ui-border">
                              <View className="flex-row items-center flex-1 pr-3">
                                <View className="h-7 w-7 rounded-lg bg-core-surface-white border border-ui-border items-center justify-center mr-2">
                                  <Text className="font-poppins-black text-[10px] text-core-primary-text-teal-700">{j.name?.charAt(0)?.toUpperCase()}</Text>
                                </View>
                                <Text className="font-poppins-bold text-xs text-ui-text">{j.name}</Text>
                              </View>
                              <View className="flex-row items-center gap-x-2">
                                {existingToken ? (
                                  <>
                                    <View className="bg-core-info-soft-blue-50 px-2.5 py-1.5 rounded-lg border border-core-info-soft-blue-200">
                                      <Text className="font-poppins-bold text-core-info-blue-700 text-[10px] tracking-wider">Code: {existingToken.token}</Text>
                                    </View>
                                    <TouchableOpacity
                                      onPress={() => openTokenModal(j, schedule.id)}
                                      className="bg-core-surface-white px-3 py-1.5 rounded-lg border border-ui-border"
                                      accessibilityRole="button"
                                      accessibilityLabel={`View or copy access code for ${j.name}`}
                                    >
                                      <Text className="font-poppins-bold text-core-primary-text-teal-700 text-[10px]">View / Copy</Text>
                                    </TouchableOpacity>
                                  </>
                                ) : (
                                  <TouchableOpacity
                                    onPress={() => openTokenModal(j, schedule.id)}
                                    className="bg-core-primary-soft-teal-50 px-3 py-1.5 rounded-lg border border-core-primary-soft-teal-200"
                                    accessibilityRole="button"
                                    accessibilityLabel={`Generate access code for ${j.name}`}
                                  >
                                    <Text className="font-poppins-bold text-core-primary-text-teal-700 text-[10px]">Generate Code</Text>
                                  </TouchableOpacity>
                                )}
                                <TouchableOpacity
                                  onPress={() => handleQuickRemoveJudge(schedule, jid)}
                                  className="bg-core-danger-soft-red-50 p-1.5 rounded-lg border border-core-danger-soft-red-100"
                                  accessibilityRole="button"
                                  accessibilityLabel={`Remove ${j.name} from this event`}
                                >
                                  <Trash2 size={14} color={coreColor("#EF4444", 'danger')} />
                                </TouchableOpacity>
                              </View>
                            </View>
                          );
                        })
                      ) : (
                        <Text className="font-poppins text-xs text-core-text-muted-gray-400 italic">No judges assigned.</Text>
                      )}
                      <TouchableOpacity 
                        className="self-start mt-1"
                        onPress={() => openPanelEditModal(schedule)}
                        accessibilityRole="button"
                        accessibilityLabel={`Edit judge panel for ${schedule.items?.item_name_en || 'event'}`}
                      >
                        <Text className="font-poppins-bold text-[10px] text-core-primary-text-teal-700">+ Edit Panel</Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                ))}
              </View>
              </ScrollView>
            )}
          </View>
        )}
      </ScrollView>

      {/* ── Add Judge Modal ── */}
      <Modal visible={isAddModalOpen} transparent animationType={judgeModalLayout.useBottomSheet ? 'slide' : 'fade'} onRequestClose={() => setIsAddModalOpen(false)}>
        <View style={{ flex: 1, backgroundColor: 'rgba(15, 23, 42, 0.52)', justifyContent: judgeModalLayout.useBottomSheet ? 'flex-end' : 'center', alignItems: 'center', padding: judgeModalLayout.outerPadding }}>
          <View style={{ width: judgeModalLayout.width, maxHeight: judgeModalLayout.maxHeight, backgroundColor: ui.colors.surface, borderTopLeftRadius: judgeModalLayout.borderRadius, borderTopRightRadius: judgeModalLayout.borderRadius, borderBottomLeftRadius: judgeModalLayout.useBottomSheet ? 0 : judgeModalLayout.borderRadius, borderBottomRightRadius: judgeModalLayout.useBottomSheet ? 0 : judgeModalLayout.borderRadius, borderWidth: 1, borderColor: ui.colors.border, overflow: 'hidden' }}>
            <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: judgeModalLayout.bodyPaddingX, paddingVertical: judgeModalLayout.bodyPaddingY }}>
              <Text className="text-xl font-poppins-black text-ssf-text mb-5">Add Judge</Text>
              <SsfInput label="Full Name *" placeholder="e.g., Abdul Rahman" value={form.name} onChangeText={v => setForm({ ...form, name: v })} className="mb-4" />
              <SsfInput label="Phone Number" placeholder="e.g., 9876543210" value={form.phone} onChangeText={v => setForm({ ...form, phone: v })} className="mb-4" />
              <SsfInput label="Specialization (comma-separated)" placeholder="e.g., Mappilappattu, Elocution" value={form.specialization} onChangeText={v => setForm({ ...form, specialization: v })} className="mb-6" />
              <SsfButton label="Add Judge" onPress={handleSave} isLoading={createJudge.isPending} className="mb-3" />
              <SsfButton label="Cancel" variant="outline" onPress={() => { setForm({ name: '', phone: '', specialization: '' }); setIsAddModalOpen(false); }} />
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* ── Generate Token Modal ── */}
      <Modal visible={isTokenModalOpen} transparent animationType={judgeWideModalLayout.useBottomSheet ? 'slide' : 'fade'} onRequestClose={() => setIsTokenModalOpen(false)}>
        <View style={{ flex: 1, backgroundColor: 'rgba(15, 23, 42, 0.52)', justifyContent: judgeWideModalLayout.useBottomSheet ? 'flex-end' : 'center', alignItems: 'center', padding: judgeWideModalLayout.outerPadding }}>
          <View style={{ width: judgeWideModalLayout.width, maxHeight: judgeWideModalLayout.maxHeight, backgroundColor: ui.colors.surface, borderTopLeftRadius: judgeWideModalLayout.borderRadius, borderTopRightRadius: judgeWideModalLayout.borderRadius, borderBottomLeftRadius: judgeWideModalLayout.useBottomSheet ? 0 : judgeWideModalLayout.borderRadius, borderBottomRightRadius: judgeWideModalLayout.useBottomSheet ? 0 : judgeWideModalLayout.borderRadius, borderWidth: 1, borderColor: ui.colors.border, paddingHorizontal: judgeWideModalLayout.bodyPaddingX, paddingVertical: judgeWideModalLayout.bodyPaddingY }}>
            <View className="flex-row items-start justify-between mb-4">
              <View>
                <Text className="text-xl font-poppins-black text-ui-text">Access Code</Text>
                <Text className="font-poppins text-ui-text-muted text-xs mt-0.5">Judge: {selectedJudgeForToken?.name}</Text>
              </View>
              <TouchableOpacity
                onPress={() => setIsTokenModalOpen(false)}
                className="h-9 w-9 rounded-lg border border-ui-border bg-core-surface-white items-center justify-center"
                accessibilityLabel="Close access code dialog"
              >
                <X size={17} color={ui.colors.textMuted} />
              </TouchableOpacity>
            </View>

            {!generatedToken ? (
              <>
                <Text className="font-poppins-bold text-xs text-ui-text mb-1">Select any uploaded or scheduled program</Text>
                <Text className="font-poppins text-[11px] text-ui-text-muted mb-2">
                  Unassigned or unscheduled programs are automatically assigned to {selectedJudgeForToken?.name} when generating the code.
                </Text>
                
                <View className="flex-row items-center bg-core-surface-white rounded-lg px-3 h-10 border border-ui-border w-full mb-3">
                  <Search size={16} color={coreColor("#9CA3AF", 'textMuted')} />
                  <TextInput
                    className="flex-1 ml-2 font-poppins text-sm text-ssf-text h-full outline-none"
                    placeholder="Search by program name or code..."
                    value={eventSearchQuery}
                    onChangeText={setEventSearchQuery}
                    accessibilityLabel="Search uploaded and scheduled programs"
                  />
                </View>

                <ScrollView style={{ maxHeight: 310 }} className="mb-4 border border-ui-border rounded-xl">
                  {modalFilteredSchedules.length === 0 ? (
                    <Text className="font-poppins text-xs text-ui-text-muted text-center py-5 px-4">
                      {eventSearchQuery.trim()
                        ? 'No programs match this search.'
                        : 'No active festival programs are available yet.'}
                    </Text>
                  ) : modalFilteredSchedules.map(s => {
                    const hasToken = !s.is_unscheduled && allTokens.some((t: any) => t.judge_id === selectedJudgeForToken?.id && t.schedule_id === s.id);
                    const isCompleted = !s.is_unscheduled && workflowStatusBySchedule[s.id]?.marks_completed === true;
                    const isScheduleCompleted = !s.is_unscheduled && normalizeScheduleLifecycleStatus(s.status) === 'completed';
                    const assignedJudgeIds = Array.isArray(s.assigned_judge_ids)
                      ? s.assigned_judge_ids
                      : [];
                    const isAssigned = assignedJudgeIds.includes(selectedJudgeForToken?.id);
                    return (
                    <TouchableOpacity
                      key={s.id}
                      onPress={() => {
                        setErrorMessage(null);
                        setSelectedScheduleId(s.id);
                        if (!s.is_unscheduled) {
                          const existing = allTokens.find(
                            (token: any) => token.judge_id === selectedJudgeForToken?.id && token.schedule_id === s.id
                          );
                          if (existing?.token) setGeneratedToken(existing.token);
                        }
                      }}
                      accessibilityRole="button"
                      accessibilityLabel={`Select ${s.items?.item_name_en || s.items?.item_name_ml || 'program'} for judge assignment and access code`}
                      accessibilityState={{
                        selected: selectedScheduleId === s.id,
                      }}
                      className={`px-4 min-h-14 py-2 justify-center border-b border-ui-border ${
                        selectedScheduleId === s.id
                          ? 'bg-core-primary-soft-teal-50'
                          : 'bg-core-surface-white'
                      }`}
                    >
                      <View className="flex-row justify-between items-start">
                        <View className="flex-1 pr-2">
                          <Text className={`font-poppins-bold text-sm ${selectedScheduleId === s.id ? 'text-ui-primary-text' : 'text-ssf-text'}`}>
                            {s.items?.item_name_en || s.items?.item_name_ml || 'Program'}
                            {s.items?.item_code ? ` (${s.items.item_code})` : ''}
                            {Array.isArray(s.items?.category_codes) && s.items.category_codes.length ? ` · ${s.items.category_codes.join(', ')}` : ''}
                          </Text>
                          <Text className="font-poppins text-xs text-ssf-text-muted mt-0.5">
                            {s.is_unscheduled
                              ? 'Uploaded Program · Not scheduled on stage yet'
                              : `${s.venues?.name || 'No Venue'} · ${formatScheduleTime(s.start_time)}`}
                          </Text>
                        </View>
                        <View className="items-end gap-y-1">
                          {hasToken && (
                            <View className="bg-core-success-soft-green-100 px-2 py-0.5 rounded border border-core-success-soft-green-200">
                              <Text className="text-[10px] text-core-success-green-700 font-poppins-bold">Code Generated</Text>
                            </View>
                          )}
                          {isAssigned && !hasToken && (
                            <View className="bg-core-info-soft-blue-50 px-2 py-0.5 rounded border border-core-info-soft-blue-200">
                              <Text className="text-[10px] text-core-info-blue-700 font-poppins-bold">Assigned</Text>
                            </View>
                          )}
                          {s.is_unscheduled && (
                            <View className="bg-core-warning-soft-amber-50 px-2 py-0.5 rounded border border-core-warning-soft-amber-200">
                              <Text className="text-[10px] text-core-warning-amber-700 font-poppins-bold">Unscheduled</Text>
                            </View>
                          )}
                          {isScheduleCompleted && (
                            <View className="bg-core-warning-soft-amber-50 px-2 py-0.5 rounded border border-core-warning-soft-amber-200">
                              <Text className="text-[10px] text-core-warning-amber-700 font-poppins-bold">Completed</Text>
                            </View>
                          )}
                          {isCompleted && (
                            <View className="bg-core-danger-soft-red-100 px-2 py-0.5 rounded border border-core-danger-soft-red-200">
                              <Text className="text-[10px] text-core-danger-red-700 font-poppins-bold">Marks Entered</Text>
                            </View>
                          )}
                          {!isAssigned && (
                            <View className="bg-core-primary-soft-teal-50 px-2 py-0.5 rounded border border-core-primary-soft-teal-200">
                              <Text className="text-[10px] text-core-primary-text-teal-700 font-poppins-bold">Will Assign</Text>
                            </View>
                          )}
                        </View>
                      </View>
                    </TouchableOpacity>
                    );
                  })}
                </ScrollView>

                {(selectedScheduleCompleted || selectedMarksCompleted) && (
                  <View className="bg-core-warning-soft-amber-50 p-3 rounded-xl mb-3 border border-core-warning-soft-amber-200 flex-row items-center">
                    <Activity size={16} color={coreColor("#B45309", 'warning')} />
                    <Text className="font-poppins-bold text-core-warning-amber-700 text-xs ml-2 flex-1">
                      {selectedScheduleCompleted ? 'This event is completed. ' : ''}{selectedMarksCompleted ? 'Marks entry is already completed. ' : ''}You can still generate or regenerate a code.
                    </Text>
                  </View>
                )}

                {errorMessage && (
                  <View className="bg-core-danger-soft-red-50 p-3 rounded-xl mb-3 border border-core-danger-soft-red-100">
                    <Text className="font-poppins text-core-danger-red-600 text-sm">{errorMessage}</Text>
                  </View>
                )}

                <View className="flex-row justify-end gap-x-2">
                  <SsfButton label="Cancel" variant="outline" onPress={() => setIsTokenModalOpen(false)} />
                  <SsfButton
                    label="Generate Code & QR"
                    onPress={() => handleGenerateToken()}
                    isLoading={isGenerating}
                    disabled={!selectedScheduleId || !selectedScheduleIsEligible}
                  />
                </View>
              </>
            ) : (
              <>
                {(selectedScheduleCompleted || selectedMarksCompleted) && (
                  <View className="bg-core-warning-soft-amber-50 p-3 rounded-xl mb-3 border border-core-warning-soft-amber-200 flex-row items-center">
                    <Activity size={16} color={coreColor("#B45309", 'warning')} />
                    <Text className="font-poppins-bold text-core-warning-amber-700 text-xs ml-2 flex-1">
                      {selectedScheduleCompleted ? 'This event is completed. ' : ''}{selectedMarksCompleted ? 'Marks entry is already completed. ' : ''}You can still generate or regenerate a code.
                    </Text>
                  </View>
                )}
                {errorMessage && (
                  <View className="bg-core-danger-soft-red-50 p-3 rounded-lg mb-3 border border-core-danger-soft-red-200">
                    <Text className="font-poppins text-core-danger-red-700 text-xs">{errorMessage}</Text>
                  </View>
                )}
                {isLoadingPrintRowCount && (
                  <View className="mb-3 flex-row items-center gap-x-2">
                    <ActivityIndicator size="small" color={coreColor('#0F766E', 'primaryText')} />
                    <Text className="font-poppins text-ui-text-muted text-xs">Loading participant count…</Text>
                  </View>
                )}
                {printRowCountError && (
                  <View className="bg-core-danger-soft-red-50 p-3 rounded-lg mb-3 border border-core-danger-soft-red-200">
                    <Text className="font-poppins text-core-danger-red-700 text-xs">{printRowCountError}</Text>
                    <TouchableOpacity
                      onPress={() => setPrintRowCountRetry((attempt) => attempt + 1)}
                      className="self-start mt-2 px-2 py-1 rounded bg-core-surface-white border border-core-danger-soft-red-200"
                      accessibilityRole="button"
                      accessibilityLabel="Retry loading participant count"
                    >
                      <Text className="font-poppins-bold text-core-danger-red-700 text-[10px]">Retry</Text>
                    </TouchableOpacity>
                  </View>
                )}
                {printError && (
                  <View className="bg-core-danger-soft-red-50 p-3 rounded-lg mb-3 border border-core-danger-soft-red-200">
                    <Text className="font-poppins text-core-danger-red-700 text-xs">{printError}</Text>
                  </View>
                )}
                <TouchableOpacity
                  onPress={() => {
                    setGeneratedToken(null);
                    setSelectedScheduleId('');
                    setEventSearchQuery('');
                    setErrorMessage(null);
                    setPrintError(null);
                  }}
                  className="self-start min-h-10 flex-row items-center gap-x-2 px-3 mb-3 bg-core-surface-white border border-ui-border rounded-lg"
                  accessibilityRole="button"
                  accessibilityLabel="Change active event"
                >
                  <Search size={15} color={coreColor('#475569', 'textMuted')} />
                  <Text className="font-poppins-bold text-xs text-ui-text">Change event</Text>
                </TouchableOpacity>
                <View className="bg-ui-muted rounded-xl p-4 items-center mb-4 border border-ui-border">
                  <View className="bg-core-surface-white p-2.5 rounded-xl mb-3 border border-ui-border">
                    <QRCode
                      value={getCurrentOriginAppUrl(`/judge?code=${encodeURIComponent(generatedToken)}`) || ''}
                      size={150}
                      color={coreColor("#065F46", 'success')}
                      backgroundColor={ui.colors.surface}
                    />
                  </View>
                  <Text className="font-poppins text-ui-text-muted text-[10px] uppercase tracking-wider">6-character code</Text>
                  <Text className="font-poppins-black text-2xl text-core-primary-text-teal-700 tracking-widest mt-1">{generatedToken}</Text>
                  <Text className="font-poppins text-ui-text-muted text-[10px] text-center mt-2 px-4">
                    Judge can scan this QR using their phone camera to instantly login, or type the code manually. Code expires after single use.
                  </Text>
                </View>

                <View className="flex-row gap-x-2 mb-3">
                  <TouchableOpacity
                    onPress={copyToken}
                    className="flex-1 h-10 flex-row items-center justify-center gap-x-2 bg-core-surface-white border border-ui-border rounded-lg"
                    accessibilityRole="button"
                    accessibilityLabel="Copy access code"
                  >
                    <Copy size={16} color={coreColor("#374151", 'text')} />
                    <Text className="font-poppins-bold text-core-text-gray-700 text-sm">Copy</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={handlePrintEvaluationSheet}
                    disabled={isPrintBlocked}
                    className={`flex-1 h-10 flex-row items-center justify-center gap-x-2 rounded-lg ${
                      isPrintBlocked
                        ? 'bg-core-primary-indigo-600/50'
                        : 'bg-button-primary'
                    }`}
                    accessibilityRole="button"
                    accessibilityLabel="Print evaluation sheet"
                    accessibilityState={{
                      disabled: isPrintBlocked,
                      busy: isLoadingPrintRowCount || isPreparingPrint,
                    }}
                  >
                    <Printer size={16} color={ui.colors.buttonForeground} />
                    <Text className="font-poppins-bold text-button-foreground text-sm">{isPreparingPrint ? 'Preparing…' : 'Print'}</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={shareToken}
                    className="flex-1 h-10 flex-row items-center justify-center gap-x-2 bg-button-primary rounded-lg"
                    accessibilityRole="button"
                    accessibilityLabel="Share access code and judge portal link"
                  >
                    <Share2 size={16} color={ui.colors.buttonForeground} />
                    <Text className="font-poppins-bold text-button-foreground text-sm">Share</Text>
                  </TouchableOpacity>
                </View>

                <TouchableOpacity
                  onPress={() => handleGenerateToken(true)}
                  disabled={isGenerating}
                  className="h-10 flex-row items-center justify-center gap-x-2 bg-core-warning-soft-amber-50 border border-core-warning-soft-amber-200 rounded-lg mb-3 active:opacity-80"
                  accessibilityRole="button"
                  accessibilityLabel="Regenerate access code and QR code"
                  accessibilityState={{ disabled: isGenerating, busy: isGenerating }}
                >
                  <RefreshCw size={15} color={coreColor("#B45309", 'warning')} />
                  <Text className="font-poppins-bold text-core-warning-amber-700 text-xs">
                    {isGenerating ? 'Regenerating...' : 'Regenerate Code & QR'}
                  </Text>
                </TouchableOpacity>

                <SsfButton label="Done" variant="outline" onPress={() => setIsTokenModalOpen(false)} />
              </>
            )}
          </View>
        </View>
      </Modal>

      {/* ── Manage Panel Modal ── */}
      <Modal visible={isPanelEditModalOpen} transparent animationType={judgeWideModalLayout.useBottomSheet ? 'slide' : 'fade'} onRequestClose={() => setIsPanelEditModalOpen(false)}>
        <View style={{ flex: 1, backgroundColor: 'rgba(15, 23, 42, 0.52)', justifyContent: judgeWideModalLayout.useBottomSheet ? 'flex-end' : 'center', alignItems: 'center', padding: judgeWideModalLayout.outerPadding }}>
          <View style={{ width: judgeWideModalLayout.width, maxHeight: judgeWideModalLayout.maxHeight, backgroundColor: ui.colors.surface, borderTopLeftRadius: judgeWideModalLayout.borderRadius, borderTopRightRadius: judgeWideModalLayout.borderRadius, borderBottomLeftRadius: judgeWideModalLayout.useBottomSheet ? 0 : judgeWideModalLayout.borderRadius, borderBottomRightRadius: judgeWideModalLayout.useBottomSheet ? 0 : judgeWideModalLayout.borderRadius, borderWidth: 1, borderColor: ui.colors.border, paddingHorizontal: judgeWideModalLayout.bodyPaddingX, paddingVertical: judgeWideModalLayout.bodyPaddingY }}>
            <View className="flex-row justify-between items-start mb-3">
              <View className="flex-1 pr-3">
                <Text className="text-xl font-poppins-black text-ssf-text">Manage Judge Panel</Text>
                <Text className="font-poppins-bold text-sm text-ui-primary-text mt-1">
                  {selectedScheduleForPanel?.items?.item_name_ml || selectedScheduleForPanel?.items?.item_name_en}
                  {selectedScheduleForPanel?.items?.item_code ? ` (${selectedScheduleForPanel.items.item_code})` : ''}
                </Text>
                <Text className="font-poppins text-xs text-core-text-muted-gray-500 mt-0.5">
                  Venue: {selectedScheduleForPanel?.venues?.name || 'N/A'}
                </Text>
              </View>
              <View className="bg-ssf-primary/10 px-3 py-1.5 rounded-full border border-ssf-primary/20">
                <Text className="font-poppins-bold text-ui-primary-text text-xs">
                  {selectedJudgeIdsForPanel.length} / {selectedScheduleForPanel?.expected_judge_count || 3} Selected
                </Text>
                <Text className="font-poppins-bold text-ui-primary-text text-[9px] text-center mt-0.5">
                  {Math.max(
                    (selectedScheduleForPanel?.expected_judge_count || 3) - selectedJudgeIdsForPanel.length,
                    0
                  )} Remaining
                </Text>
              </View>
            </View>

            {selectedJudgeIdsForPanel.length > (selectedScheduleForPanel?.expected_judge_count || 3) && (
              <View className="bg-core-danger-soft-red-50 p-3 rounded-xl mb-3 border border-core-danger-soft-red-200">
                <Text className="font-poppins-bold text-core-danger-red-700 text-xs">
                  {selectedJudgeIdsForPanel.length - (selectedScheduleForPanel?.expected_judge_count || 3)}
                  {' '}extra judge(s) assigned. Remove the extra judge(s) before saving.
                </Text>
              </View>
            )}

            {panelErrorMessage && (
              <View className="bg-core-danger-soft-red-50 p-3 rounded-xl mb-3 border border-core-danger-soft-red-200">
                <Text className="font-poppins-bold text-core-danger-red-700 text-xs">{panelErrorMessage}</Text>
              </View>
            )}

            <View className="flex-row items-center bg-core-surface-muted-gray-50 rounded-lg px-3 h-10 border border-core-border-gray-200 w-full mb-3">
              <Search size={16} color={coreColor("#9CA3AF", 'textMuted')} />
              <TextInput
                className="flex-1 ml-2 font-poppins text-sm text-ssf-text h-full outline-none"
                placeholder="Search judge by name or spec..."
                value={panelJudgeSearchQuery}
                onChangeText={setPanelJudgeSearchQuery}
                accessibilityLabel="Search judges by name or specialization"
              />
            </View>

            <ScrollView style={{ maxHeight: 260 }} className="mb-4">
              {filteredJudgesForPanel.length > 0 ? (
                filteredJudgesForPanel.map(j => {
                  const isSelected = selectedJudgeIdsForPanel.includes(j.id);
                  const panelIsFull = selectedJudgeIdsForPanel.length
                    >= (selectedScheduleForPanel?.expected_judge_count || 3);
                  const isDisabled = panelIsFull && !isSelected;
                  return (
                    <TouchableOpacity
                      key={j.id}
                      onPress={() => handleToggleJudgeForPanel(j.id)}
                      disabled={isDisabled}
                      accessibilityRole="checkbox"
                      accessibilityLabel={`${isSelected ? 'Remove' : 'Add'} ${j.name} ${isSelected ? 'from' : 'to'} this judge panel`}
                      accessibilityState={{ checked: isSelected, disabled: isDisabled }}
                      className={`flex-row items-center justify-between p-3 rounded-xl mb-2 border ${
                        isSelected
                          ? 'bg-ssf-primary/10 border-button-border'
                          : isDisabled
                            ? 'bg-core-surface-muted-gray-100 border-core-border-gray-200 opacity-40'
                            : 'bg-core-surface-muted-gray-50 border-core-border-gray-200'
                      }`}
                    >
                      <View className="flex-row items-center flex-1 pr-2">
                        <View className={`w-8 h-8 rounded-full items-center justify-center mr-3 ${isSelected ? 'bg-ssf-primary' : 'bg-core-surface-strong-gray-200'}`}>
                          <Text className={`font-poppins-bold text-xs ${isSelected ? 'text-core-on-primary-white' : 'text-core-text-gray-600'}`}>{j.name.charAt(0)}</Text>
                        </View>
                        <View className="flex-1">
                          <Text className={`font-poppins-bold text-sm ${isSelected ? 'text-button-text' : 'text-ssf-text'}`}>{j.name}</Text>
                          {j.specialization && j.specialization.length > 0 && (
                            <Text className="font-poppins text-xs text-core-text-muted-gray-500">{Array.isArray(j.specialization) ? j.specialization.join(', ') : j.specialization}</Text>
                          )}
                        </View>
                      </View>
                      <View className={`w-6 h-6 rounded-md items-center justify-center border ${isSelected ? 'bg-ssf-primary border-button-border' : 'border-core-border-gray-300 bg-core-surface-white'}`}>
                        {isSelected && <Text className="font-poppins-bold text-core-on-primary-white text-xs">✓</Text>}
                      </View>
                    </TouchableOpacity>
                  );
                })
              ) : (
                <Text className="font-poppins text-xs text-core-text-muted-gray-400 italic text-center py-4">No judges found matching search.</Text>
              )}
            </ScrollView>

            <SsfButton
              label="Save Panel Changes"
              onPress={handleSavePanel}
              isLoading={assignJudges.isPending}
              className="mb-3"
            />
            <SsfButton label="Cancel" variant="outline" onPress={() => setIsPanelEditModalOpen(false)} />
          </View>
        </View>
      </Modal>

      <ConfirmActionModal
        visible={!!confirmState}
        title={confirmState?.title || ''}
        message={confirmState?.message || ''}
        confirmLabel={confirmState?.confirmLabel || 'Confirm'}
        tone="danger"
        loading={!!confirmState?.busy}
        errorMessage={confirmState?.error ?? null}
        onCancel={() => {
          if (!confirmState?.busy) setConfirmState(null);
        }}
        onConfirm={() => {
          if (confirmState) void confirmState.onConfirm();
        }}
      />
    </View>

    {/* Assets are rendered off-screen so the print document can reuse the exact
        colored logo and generated QR without depending on the app page layout. */}
    {Platform.OS === 'web' && generatedToken && selectedScheduleId && (
      <View
        pointerEvents="none"
        style={{ position: 'absolute', left: -10000, top: 0, width: 160, height: 160, opacity: 0 }}
      >
        <View id="evaluation-sheet-logo">
          <FesteventLogo size={48} />
        </View>
        <View id="evaluation-sheet-qr">
          <QRCode
            value={getCurrentOriginAppUrl(`/judge?code=${encodeURIComponent(generatedToken)}`) || ''}
            size={140}
            color="#000000"
            backgroundColor={ui.colors.surface}
          />
        </View>
      </View>
    )}
    </>
  );
}
