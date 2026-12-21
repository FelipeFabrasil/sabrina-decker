package com.sabrinadecker.scheduling.whatsapp;

/**
 * Canonical Brazil WhatsApp digits so Clientes stored as {@code 11999998888} match Evolution {@code
 * 5511999998888}.
 */
public final class PhoneNumbers {

    private PhoneNumbers() {}

    public static String digits(String phone) {
        if (phone == null) {
            return "";
        }
        return phone.replaceAll("\\D", "");
    }

    /** Digits with country code 55 when the number is a Brazilian DDD + local number. */
    public static String canonical(String phone) {
        String digits = digits(phone);
        if (digits.startsWith("55") && (digits.length() == 12 || digits.length() == 13)) {
            return digits;
        }
        if (digits.length() == 10 || digits.length() == 11) {
            return "55" + digits;
        }
        return digits;
    }

    public static boolean same(String left, String right) {
        String a = canonical(left);
        String b = canonical(right);
        return !a.isBlank() && a.equals(b);
    }

    /** Local form used in the admin Clientes form (DDD + número, no country code). */
    public static String localDisplay(String phone) {
        String canonical = canonical(phone);
        if (canonical.startsWith("55") && (canonical.length() == 12 || canonical.length() == 13)) {
            return canonical.substring(2);
        }
        return canonical;
    }

    public static boolean usableClientPhone(String phone) {
        String canonical = canonical(phone);
        return canonical.length() >= 10 && canonical.length() <= 15;
    }
}
