import React, { useState, useCallback, useEffect } from 'react';
import { View, Text, StyleSheet, ScrollView, Pressable, TextInput, Platform, Linking } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Colors } from '../src/theme/colors';
import ScreenHeader from '../src/components/ScreenHeader';
import ScreenTabs from '../src/components/ScreenTabs';
import GameCard from '../src/components/GameCard';
import useGameStore from '../src/store/gameStore';
import { formatCurrency } from '../src/utils/format';
import { GEM_CASH_RATE } from '../src/constants/rewards';
import { connectStore, disconnectStore, GEM_PRODUCTS, isNativeStoreAvailable, purchaseProduct, restoreRemoveAds, StoreProduct } from '../src/services/iapManager';
import { saveProfile } from '../src/utils/storage';
import { showGameDialog } from '../src/components/GameDialog';
import { fulfillPurchase } from '../src/services/purchaseFulfillment';

export default function SupportScreen() {
  const router = useRouter();
  const profile = useGameStore((s) => s?.profile);
  const convertGemsToCash = useGameStore((s) => s?.convertGemsToCash);
  const grantAdReward = useGameStore((s) => s?.grantAdReward);
  const getAdUsage = useGameStore((s) => s?.getAdUsage);
  const setAdsRemoved = useGameStore((s) => s.setAdsRemoved);
  const getDailyLoginStatus = useGameStore((s) => s.getDailyLoginStatus);
  const claimDailyLoginReward = useGameStore((s) => s.claimDailyLoginReward);
  const cash = useGameStore((s) => s?.cash ?? 0);
  const [convertAmount, setConvertAmount] = useState('');
  const [supporterMessage, setSupporterMessage] = useState('');
  const [restoreMessage, setRestoreMessage] = useState('');
  const [storeProducts, setStoreProducts] = useState<Record<string, StoreProduct>>({});
  const [purchaseMessage, setPurchaseMessage] = useState('');
  const [purchasing, setPurchasing] = useState(false);
  const [loginMessage, setLoginMessage] = useState('');
  const [activeTab, setActiveTab] = useState<'rewards' | 'store' | 'help'>('rewards');

  const gems = profile?.gems ?? 0;
  const supporterUsage = getAdUsage?.() ?? { watchedToday: 0, remaining: 0, limit: 0, limitReached: true };
  const storeAvailable = isNativeStoreAvailable();
  const adsRemoved = profile?.adsRemoved ?? false;
  const loginStatus = getDailyLoginStatus();

  useEffect(() => {
    let mounted = true;
    connectStore({
      onSuccess: async (productId, purchaseId, finish) => {
        try {
          const state = useGameStore.getState();
          const result = fulfillPurchase(state.profile, productId, purchaseId);
          if (!result.recognized) throw new Error(`Unknown store product: ${productId}`);
          if (!result.duplicate) {
            useGameStore.setState({ profile: result.profile });
            await saveProfile(result.profile);
          }
          await finish(result.isConsumable);
          if (mounted) setPurchaseMessage(result.duplicate
            ? 'This purchase was already applied.'
            : result.gemsGranted > 0 ? `${result.gemsGranted} gems added.` : 'Supporter benefits restored.');
        } finally {
          if (mounted) setPurchasing(false);
        }
      },
      onError: (message) => {
        if (mounted) { setPurchasing(false); setPurchaseMessage(message); }
      },
    }).then((products) => {
      if (mounted) setStoreProducts(Object.fromEntries(products.map((product) => [product.id, product])));
    });
    return () => { mounted = false; disconnectStore(); };
  }, [setAdsRemoved]);

  const handleSupporterReward = useCallback(() => {
    const granted = grantAdReward?.() ?? false;
    setSupporterMessage(granted ? 'Claimed 20 Gems!' : 'Daily supporter reward unavailable.');
  }, [grantAdReward]);

  const handlePurchase = async (productId: string) => {
    if (!storeAvailable) {
      setPurchaseMessage('Purchases require the installed Google Play app; they are unavailable in Expo Go and web.');
      return;
    }
    try {
      setPurchasing(true);
      setPurchaseMessage('Opening Google Play…');
      await purchaseProduct(productId);
    } catch (error) {
      setPurchasing(false);
      setPurchaseMessage(error instanceof Error ? error.message : 'Purchase could not be started.');
    }
  };

  const handleRestore = async () => {
    if (purchasing) return;
    try {
      setPurchasing(true);
      setRestoreMessage('Checking previous purchases…');
      if (await restoreRemoveAds()) {
        setAdsRemoved();
        setRestoreMessage('Supporter benefits restored. Open Rewards to claim your daily benefit.');
      } else setRestoreMessage('No previous supporter purchase was found on this store account.');
    } catch {
      setRestoreMessage('Purchases could not be restored right now. Please try again.');
    } finally {
      setPurchasing(false);
    }
  };

  const handleConvert = () => {
    const amount = parseInt(convertAmount, 10);
    if (isNaN(amount) || amount <= 0) {
      showGameDialog({ title: 'Invalid Amount', message: 'Please enter a valid number of gems.' });
      return;
    }
    if (amount > gems) {
      showGameDialog({ title: 'Not Enough Gems', message: `You only have ${gems} gems.` });
      return;
    }
    const cashGain = amount * GEM_CASH_RATE;
    const message = `Convert ${amount} gems into ${formatCurrency(cashGain)}?`;
    const convert = () => {
      convertGemsToCash?.(amount);
      setConvertAmount('');
    };
    showGameDialog({ title: 'Convert Gems', message, confirmText: 'Convert', onConfirm: convert });
  };

  const handleDailyLogin = () => {
    const reward = claimDailyLoginReward();
    setLoginMessage(reward > 0 ? `Claimed ${reward} gems! Come back tomorrow for another 10 gems.` : 'Today’s reward has already been claimed.');
  };

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <ScreenHeader
        title="Support"
        subtitle="Rewards, Gems, purchases and privacy"
        showBack
        onBack={() => router.back()}
        accentColor={Colors.premium}
      />
      <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollContent}>
        {/* Gem Balance */}
        <GameCard
          variant="hero"
          eyebrow="ACCOUNT REWARDS"
          title="Support & Gems"
          accentColor={Colors.premium}
        >
          <View style={styles.balanceRow}>
            <View style={styles.balanceItem}>
              <Ionicons name="diamond" size={25} color={Colors.premium} />
              <Text style={styles.balanceValue}>{gems}</Text>
              <Text style={styles.balanceLabel}>Gems</Text>
            </View>
            <View style={styles.balanceDivider} />
            <View style={styles.balanceItem}>
              <Ionicons name="cash" size={25} color={Colors.primary} />
              <Text style={styles.balanceValue}>{formatCurrency(cash)}</Text>
              <Text style={styles.balanceLabel}>Cash</Text>
            </View>
          </View>
        </GameCard>

        <ScreenTabs
          items={[
            { key: 'rewards', label: 'Rewards', icon: 'gift-outline' },
            { key: 'store', label: 'Store', icon: 'bag-outline' },
            { key: 'help', label: 'Help', icon: 'help-circle-outline' },
          ]}
          activeKey={activeTab}
          onChange={setActiveTab}
          accentColor={Colors.premium}
        />

        {activeTab === 'rewards' && (
          <>
        <GameCard title="Daily Login Reward">
          <Text style={styles.desc}>Everyone can claim 10 Gems once per day, across all save slots. No purchase needed.</Text>
          <Pressable style={[styles.rewardBtn, !loginStatus.available && styles.disabledBtn]} onPress={handleDailyLogin} disabled={!loginStatus.available}>
            <Ionicons name="gift" size={21} color={Colors.white} />
            <Text style={styles.rewardBtnText}>{loginStatus.available ? `Claim ${loginStatus.reward} gems` : 'Claimed today'}</Text>
            {loginStatus.available && <View style={styles.claimDot} />}
          </Pressable>
          {loginMessage !== '' && <Text style={styles.purchaseMessage}>{loginMessage}</Text>}
        </GameCard>

        {adsRemoved && <GameCard title="Daily Supporter Reward">
          <Text style={styles.desc}>Your previous purchase remains recognized. Claim 20 extra Gems, one education completion and one temporary project or upgrade slot each day across all saves. You can also claim one permanent company slot per day until the 10-company limit.</Text>
          <Pressable style={[styles.rewardBtn, supporterUsage.limitReached && styles.disabledBtn]} disabled={supporterUsage.limitReached} onPress={handleSupporterReward}>
            <Ionicons name="gift" size={22} color={Colors.white} />
            <Text style={styles.rewardBtnText}>{supporterUsage.limitReached ? 'Claimed today' : 'Claim 20 Gems'}</Text>
          </Pressable>
          {!!supporterMessage && <Text style={styles.adMsg}>{supporterMessage}</Text>}
        </GameCard>}

        {/* Convert Gems to Cash */}
        <GameCard title="Convert Gems → Cash">
          <Text style={styles.desc}>1 gem = {formatCurrency(GEM_CASH_RATE)} in-game cash</Text>
          <View style={styles.convertRow}>
            <TextInput
              style={styles.convertInput}
              placeholder="Gems to convert"
              placeholderTextColor={Colors.textMuted}
              value={convertAmount}
              onChangeText={setConvertAmount}
              keyboardType="number-pad"
            />
            <Pressable
              style={[styles.convertBtn, (!convertAmount || parseInt(convertAmount, 10) <= 0) && styles.disabledBtn]}
              onPress={handleConvert}
              disabled={!convertAmount || parseInt(convertAmount, 10) <= 0}
            >
              <Text style={styles.convertBtnText}>Convert</Text>
            </Pressable>
          </View>
          {convertAmount && parseInt(convertAmount, 10) > 0 && (
            <Text style={styles.convertPreview}>
              {convertAmount} gems = {formatCurrency(parseInt(convertAmount, 10) * GEM_CASH_RATE)} cash
            </Text>
          )}
        </GameCard>

          </>
        )}

        {activeTab === 'store' && (
          <>
        {storeAvailable && <GameCard title="Previous purchases">
          <Text style={styles.desc}>{adsRemoved ? 'Legacy supporter benefits are active.' : 'Previously supported Life Empire? Restore your permanent entitlement using the original store account.'}</Text>
          {!adsRemoved && <Pressable accessibilityRole="button" onPress={handleRestore} disabled={purchasing}><Text style={styles.restoreText}>Restore purchase</Text></Pressable>}
          {!!restoreMessage && <Text style={styles.purchaseMessage}>{restoreMessage}</Text>}
        </GameCard>}
        {/* Buy Gems */}
        <GameCard title="Purchase Gems">
          <Text style={styles.desc}>{storeAvailable ? 'Prices below come directly from Google Play for your account region.' : 'Store prices are shown in the installed Google Play app.'}</Text>
          {GEM_PRODUCTS.map((pack) => (
            <Pressable key={pack.id} disabled={purchasing} style={[styles.packRow, purchasing && styles.disabledBtn]} onPress={() => handlePurchase(pack.id)}>
              <View style={styles.packLeft}>
                <Ionicons name="diamond" size={20} color={Colors.premium} />
                <Text style={styles.packGems}>{pack.gems} Gems</Text>
              </View>
              <View style={styles.packPriceBtn}>
                <Text style={styles.packPrice}>{storeProducts[pack.id]?.displayPrice ?? pack.fallbackPrice}</Text>
              </View>
            </Pressable>
          ))}
          {!!purchaseMessage && <Text style={styles.purchaseMessage}>{purchaseMessage}</Text>}
        </GameCard>

          </>
        )}

        {activeTab === 'help' && (
          <>
        <GameCard title="Privacy & Support">
          <View style={styles.privacyActions}>
            <Pressable style={styles.rewardBtn} onPress={() => router.push('/privacy')}>
              <Ionicons name="document-text" size={20} color={Colors.white} />
              <Text style={styles.rewardBtnText}>Read Privacy Policy</Text>
            </Pressable>
            <Pressable style={styles.rewardBtn} onPress={() => Linking.openURL('mailto:Developerelroy@gmail.com')}>
              <Ionicons name="mail" size={20} color={Colors.white} />
              <Text style={styles.rewardBtnText}>Contact Support</Text>
            </Pressable>
          </View>
        </GameCard>
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  scroll: { flex: 1 },
  scrollContent: { padding: 16 },
  balanceRow: { flexDirection: 'row', alignItems: 'center' },
  balanceItem: { flex: 1, alignItems: 'center', gap: 4 },
  balanceValue: { color: Colors.textPrimary, fontSize: 22, fontWeight: '700' },
  balanceLabel: { color: Colors.textMuted, fontSize: 12 },
  balanceDivider: { width: 1, height: 50, backgroundColor: Colors.cardBorder },
  desc: { color: Colors.textSecondary, fontSize: 14, marginBottom: 12 },
  rewardBtn: { backgroundColor: Colors.premium, borderRadius: 12, padding: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 },
  rewardBtnText: { color: Colors.white, fontSize: 16, fontWeight: '700' },
  adSupportNote: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, backgroundColor: Colors.elevated, borderRadius: 10, padding: 12, marginBottom: 12 },
  adSupportText: { flex: 1, color: Colors.textSecondary, fontSize: 13, lineHeight: 18 },
  testAdLabel: { color: Colors.warning, fontSize: 12, fontWeight: '700', textAlign: 'center', marginBottom: 10 },
  adDiagnosticMeta: { color: Colors.textMuted, fontSize: 11, lineHeight: 17, marginBottom: 8 },
  adDiagnosticBtn: { alignSelf: 'flex-start', minHeight: 40, flexDirection: 'row', alignItems: 'center', gap: 7,
    backgroundColor: Colors.premium, borderRadius: 9, paddingHorizontal: 12, marginBottom: 6 },
  adDiagnosticBtnText: { color: Colors.white, fontSize: 12, fontWeight: '700' },
  privacyActions: { gap: 10 },
  disabledBtn: { opacity: 0.5 },
  packRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', backgroundColor: Colors.elevated, borderRadius: 10, padding: 14, marginBottom: 8 },
  packLeft: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  packGems: { color: Colors.textPrimary, fontSize: 16, fontWeight: '600' },
  packPriceBtn: { backgroundColor: Colors.primary, borderRadius: 8, paddingHorizontal: 16, paddingVertical: 8 },
  packPrice: { color: Colors.white, fontSize: 14, fontWeight: '700' },
  convertRow: { flexDirection: 'row', gap: 10 },
  convertInput: { flex: 1, backgroundColor: Colors.elevated, color: Colors.textPrimary, borderRadius: 10, paddingHorizontal: 14, paddingVertical: 12, fontSize: 16, borderWidth: 1, borderColor: Colors.cardBorder },
  convertBtn: { backgroundColor: '#8B5CF6', borderRadius: 10, paddingHorizontal: 20, justifyContent: 'center' },
  convertBtnText: { color: Colors.white, fontSize: 14, fontWeight: '700' },
  convertPreview: { color: Colors.primary, fontSize: 13, marginTop: 8, textAlign: 'center' },
  adMsg: { fontSize: 13, marginTop: 10, textAlign: 'center', fontWeight: '600' },
  removeAdsRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  removeAdsCopy: { flex: 1 },
  removeAdsTitle: { color: Colors.textPrimary, fontSize: 16, fontWeight: '700', marginBottom: 4 },
  removeAdsBenefit: { color: Colors.textMuted, fontSize: 11, lineHeight: 16, marginTop: 8 },
  restoreText: { color: Colors.primary, fontSize: 13, fontWeight: '700', marginTop: 10, textAlign: 'center' },
  purchaseMessage: { color: Colors.textSecondary, fontSize: 13, marginTop: 10, textAlign: 'center' },
  claimDot: { position: 'absolute', top: 8, right: 8, width: 10, height: 10, borderRadius: 5, backgroundColor: Colors.negative },
});
