import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';

export type AppLanguage = 'en' | 'ne';
export type DateDisplayFormat = 'BS' | 'AD' | 'BOTH';

const LANG_KEY = 'salaryall_language';
const DATE_FMT_KEY = 'salaryall_date_format';

const DICTIONARY: Record<AppLanguage, Record<string, string>> = {
  en: {
    brandName: 'SalaryAll',
    brandSubtitle: 'Nepal Payroll System',
    // Navigation
    navDashboard: 'Dashboard',
    navEmployees: 'Employees',
    navAttendanceLeave: 'Attendance & Leave',
    navPayrollRun: 'Payroll Run',
    navDisbursement: 'Disbursement',
    navPayslipsReports: 'Payslips & Reports',
    navSettings: 'Settings',
    navMyProfile: 'My Profile',
    navMySalary: 'My Salary',
    navMyPayslips: 'My Payslips',
    navMyAttendance: 'My Attendance',
    navMyLeave: 'My Leave',
    navPaymentHistory: 'Payment History',
    navAccount: 'Account',
    signOut: 'Sign Out',
    // Login
    welcomeBack: 'Welcome Back',
    createAdminAccount: 'Create admin account',
    loginSubtitle: 'Sign in to your Salary and Payroll Management System.',
    adminRole: 'Admin',
    employeeRole: 'Employee',
    identifierLabel: 'Email address',
    identifierPlaceholder: 'you@company.com',
    passwordLabel: 'Password',
    forgotPassword: 'Forgot password?',
    signIn: 'Sign In',
    signingIn: 'Signing in...',
    rememberMe: 'Remember me',
    resetTitle: 'Request Password Reset',
    resetHint: 'Enter your Email or Employee ID. Your administrator will reset your password.',
    sendResetRequest: 'Send Reset Request',
    backToLogin: 'Back to Sign In',
    // Dashboard
    payrollDashboard: 'Payroll Dashboard',
    manageEmployees: 'Manage Employees',
    fullPayrollRun: 'Full Payroll Run',
    totalEmployees: 'Total Employees',
    presentToday: 'Present Today',
    onLeaveToday: 'On Leave Today',
    monthlyPayroll: 'Monthly Payroll',
    payrollSummaries: 'Payroll Summaries',
    recentActivities: 'Recent Activities',
    processPayroll: 'Process Payroll',
    generatePayroll: 'Generate Payroll',
    ssfEnrollment: 'SSF Enrollment',
    epfCitEnrollment: 'EPF & CIT Enrollment',
    // Settings
    languageLabel: 'Display Language',
    dateFormatLabel: 'Date Format',
    saveSettings: 'Save All Payroll Settings',
    // Employee Portal
    basicSalary: 'Basic Salary',
    latestNetPay: 'Latest Net Pay',
    leaveBalance: 'Leave Balance',
    salaryStructure: 'My Salary Structure',
    statutoryDetails: 'Statutory Contributions (Nepal)',
    changePassword: 'Change Password',
    currentPassword: 'Current Password',
    newPassword: 'New Password',
    confirmPassword: 'Confirm New Password',
    updatePassword: 'Update Password',
    noPaymentsYet: 'No salary payments recorded yet.',
  },
  ne: {
    brandName: 'स्यालरीअल',
    brandSubtitle: 'नेपाल तलब व्यवस्थापन प्रणाली',
    // Navigation
    navDashboard: 'ड्यासबोर्ड',
    navEmployees: 'कर्मचारीहरू',
    navAttendanceLeave: 'हाजिरी र बिदा',
    navPayrollRun: 'तलब प्रक्रिया',
    navDisbursement: 'तलब भुक्तानी',
    navPayslipsReports: 'पेस्लिप र रिपोर्ट',
    navSettings: 'सेटिङहरू',
    navMyProfile: 'मेरो प्रोफाइल',
    navMySalary: 'मेरो तलब',
    navMyPayslips: 'मेरा पेस्लिपहरू',
    navMyAttendance: 'मेरो हाजिरी',
    navMyLeave: 'मेरो बिदा',
    navPaymentHistory: 'भुक्तानी इतिहास',
    navAccount: 'खाता',
    signOut: 'बाहिर निस्कनुहोस्',
    // Login
    welcomeBack: 'फेरि स्वागत छ',
    createAdminAccount: 'व्यवस्थापक खाता बनाउनुहोस्',
    loginSubtitle: 'अगाडि बढ्न आफ्नो खाता प्रकार छान्नुहोस्',
    adminRole: 'व्यवस्थापक',
    employeeRole: 'कर्मचारी',
    identifierLabel: 'इमेल वा कर्मचारी आईडी',
    identifierPlaceholder: 'you@company.com वा EMP-001',
    passwordLabel: 'पासवर्ड',
    forgotPassword: 'पासवर्ड बिर्सनुभयो?',
    signIn: 'लगइन गर्नुहोस्',
    signingIn: 'लगइन हुँदैछ...',
    rememberMe: 'मलाई सम्झनुहोस्',
    resetTitle: 'पासवर्ड रिसेट अनुरोध',
    resetHint: 'आफ्नो इमेल वा कर्मचारी आईडी लेख्नुहोस्। व्यवस्थापकले पासवर्ड रिसेट गर्नुहुनेछ।',
    sendResetRequest: 'रिसेट अनुरोध पठाउनुहोस्',
    backToLogin: 'लगइनमा फर्कनुहोस्',
    // Dashboard
    payrollDashboard: 'तलब ड्यासबोर्ड',
    manageEmployees: 'कर्मचारी व्यवस्थापन',
    fullPayrollRun: 'पूरा तलब प्रक्रिया',
    totalEmployees: 'जम्मा कर्मचारी',
    presentToday: 'आज उपस्थित',
    onLeaveToday: 'आज बिदामा',
    monthlyPayroll: 'मासिक तलब',
    payrollSummaries: 'तलब सारांश',
    recentActivities: 'हालका गतिविधिहरू',
    processPayroll: 'तलब प्रशोधन',
    generatePayroll: 'तलब तयार गर्नुहोस्',
    ssfEnrollment: 'SSF आबद्धता',
    epfCitEnrollment: 'EPF र CIT आबद्धता',
    // Settings
    languageLabel: 'भाषा',
    dateFormatLabel: 'मिति ढाँचा',
    saveSettings: 'सबै सेटिङहरू सुरक्षित गर्नुहोस्',
    // Employee Portal
    basicSalary: 'आधारभूत तलब',
    latestNetPay: 'पछिल्लो खुद तलब',
    leaveBalance: 'बाँकी बिदा',
    salaryStructure: 'मेरो तलब संरचना',
    statutoryDetails: 'वैधानिक योगदान (नेपाल)',
    changePassword: 'पासवर्ड परिवर्तन गर्नुहोस्',
    currentPassword: 'हालको पासवर्ड',
    newPassword: 'नयाँ पासवर्ड',
    confirmPassword: 'नयाँ पासवर्ड पुष्टि गर्नुहोस्',
    updatePassword: 'पासवर्ड अद्यावधिक गर्नुहोस्',
    noPaymentsYet: 'अहिलेसम्म कुनै तलब भुक्तानी रेकर्ड गरिएको छैन।',
  },
};

interface LanguageContextValue {
  language: AppLanguage;
  dateFormat: DateDisplayFormat;
  setLanguage: (lang: AppLanguage) => void;
  setDateFormat: (fmt: DateDisplayFormat) => void;
  t: (key: string, fallback?: string) => string;
}

const LanguageContext = createContext<LanguageContextValue | null>(null);

export const LanguageProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [language, setLanguageState] = useState<AppLanguage>(() => {
    try {
      return localStorage.getItem(LANG_KEY) === 'ne' ? 'ne' : 'en';
    } catch {
      return 'en';
    }
  });

  const [dateFormat, setDateFormatState] = useState<DateDisplayFormat>(() => {
    try {
      const saved = localStorage.getItem(DATE_FMT_KEY);
      if (saved === 'BS' || saved === 'AD' || saved === 'BOTH') return saved;
      return 'BOTH';
    } catch {
      return 'BOTH';
    }
  });

  useEffect(() => {
    document.documentElement.lang = language;
  }, [language]);

  const setLanguage = useCallback((lang: AppLanguage) => {
    setLanguageState(lang);
    try {
      localStorage.setItem(LANG_KEY, lang);
    } catch {
      // ignore storage errors
    }
  }, []);

  const setDateFormat = useCallback((fmt: DateDisplayFormat) => {
    setDateFormatState(fmt);
    try {
      localStorage.setItem(DATE_FMT_KEY, fmt);
    } catch {
      // ignore storage errors
    }
  }, []);

  const t = useCallback(
    (key: string, fallback?: string) => {
      return DICTIONARY[language]?.[key] || DICTIONARY.en[key] || fallback || key;
    },
    [language]
  );

  return (
    <LanguageContext.Provider value={{ language, dateFormat, setLanguage, setDateFormat, t }}>
      {children}
    </LanguageContext.Provider>
  );
};

export function useLanguage() {
  const ctx = useContext(LanguageContext);
  if (!ctx) {
    throw new Error('useLanguage must be used inside LanguageProvider');
  }
  return ctx;
}
