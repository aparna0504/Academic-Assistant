// Small things kept on this phone (or in this browser) between visits.
import * as SecureStore from 'expo-secure-store'
import { Platform } from 'react-native'

const web = Platform.OS === 'web'

export const recall = async (key) => (web ? localStorage.getItem(key) : SecureStore.getItemAsync(key))
export const keep = async (key, value) => (web ? localStorage.setItem(key, value) : SecureStore.setItemAsync(key, value))
export const forget = async (key) => (web ? localStorage.removeItem(key) : SecureStore.deleteItemAsync(key))
