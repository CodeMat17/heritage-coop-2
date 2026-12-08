import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export default defineSchema({
  users: defineTable({
    externalId: v.string(),
    name: v.string(),
    email: v.string(),
    isOnboarded: v.optional(v.boolean()),
    selectedPackage: v.optional(v.string()),
    packageSelectedAt: v.optional(v.number()),
    registrationRef: v.optional(v.string()),
    registrationPaid: v.optional(v.boolean()),
    registrationPaidAt: v.optional(v.number()),
    registrationAmountPaid: v.optional(v.number()),
    registrationWelcomeEmailSent: v.optional(v.boolean()),
    isAdmin: v.optional(v.boolean()),
    registeredByAdmin: v.optional(v.boolean()),
    accountClaimed: v.optional(v.boolean()),
    claimedAt: v.optional(v.number()),
    registrationRecordedBy: v.optional(v.string()),
    registrationPaymentMethod: v.optional(v.string()),
    // Package + time of the member's last registration checkout; used to block
    // upgrades while a payment for the cheaper package may still settle.
    registrationCheckoutPackage: v.optional(v.string()),
    registrationCheckoutStartedAt: v.optional(v.number()),
  })
    .index("byExternalId", ["externalId"])
    .index("byEmail", ["email"])
    .index("byRegistrationRef", ["registrationRef"])
    .searchIndex("search_name", { searchField: "name" }),

  userData: defineTable({
    userId: v.id("users"),
    fullName: v.string(),
    gender: v.string(),
    nickName: v.string(),
    motherMaidenName: v.string(),
    dateOfBirth: v.string(),
    placeOfBirth: v.string(),
    nationality: v.string(),
    stateOfOrigin: v.string(),
    lga: v.string(),
    homeTown: v.string(),
    maritalStatus: v.string(),
    mobilePhoneNumber: v.string(),
    otherPhoneNumber: v.optional(v.string()),
    residentialAddress: v.string(),
    permanentAddress: v.string(),
    taxIdentificationNumber: v.optional(v.string()),
    typeOfTrade: v.string(),
    yearsInTrade: v.number(),
    otherTradeOrSkill: v.optional(v.string()),
    meansOfIdentification: v.string(),
    meansOfIdentificationStartDate: v.string(),
    meansOfIdentificationExpiryDate: v.string(),
    educationalBackground: v.string(),
    // Banking
    accountName: v.string(),
    accountNumber: v.string(),
    bankName: v.string(),
    bvn: v.string(),
    // Next of kin
    nokSurname: v.string(),
    nokFirstName: v.string(),
    nokOtherName: v.string(),
    nokTitle: v.string(),
    nokDateOfBirth: v.string(),
    nokGender: v.string(),
    nokRelationship: v.string(),
    nokPhoneNumber: v.string(),
    nokEmail: v.string(),
    nokHouseAddress: v.string(),
  }).index("byUserId", ["userId"]),

  userContributions: defineTable({
    userId: v.id("users"),
    transactionRef: v.string(),
    amount: v.number(),
    daysCount: v.number(),
    coveredDates: v.array(v.string()),
    status: v.string(),
    squadCreatedAt: v.optional(v.string()),
    gatewayRef: v.optional(v.string()),
    currency: v.optional(v.string()),
    recordedBy: v.optional(v.string()),
    paymentMethod: v.optional(v.string()),
    packageId: v.optional(v.string()),
  })
    .index("byUserId", ["userId"])
    .index("byTransactionRef", ["transactionRef"])
    .index("byStatus", ["status"]),

  userLoans: defineTable({
    userId: v.id("users"),
    amount: v.number(),
    packageId: v.string(),
    status: v.string(),
    appliedAt: v.number(),
    approvedAt: v.optional(v.number()),
    disbursedAt: v.optional(v.number()),
    clearedAt: v.optional(v.number()),
    rejectedAt: v.optional(v.number()),
    notes: v.optional(v.string()),
  })
    .index("byUserId", ["userId"])
    .index("byStatus", ["status"]),

  // Log of automated emails. `dedupeKey` guarantees each reminder/receipt is
  // sent at most once (e.g. "daily-reminder:<userId>:2026-10-20").
  notifications: defineTable({
    dedupeKey: v.string(),
    kind: v.string(),
    recipient: v.string(),
    userId: v.optional(v.id("users")),
    subject: v.string(),
    status: v.union(v.literal("sent"), v.literal("failed")),
    error: v.optional(v.string()),
    providerId: v.optional(v.string()),
    sentAt: v.number(),
  })
    .index("byDedupeKey", ["dedupeKey"])
    .index("byUserId", ["userId"]),

  content: defineTable({
    key: v.string(),
    data: v.any(),
    updatedAt: v.number(),
    updatedBy: v.string(),
  }).index("byKey", ["key"]),

  packages: defineTable({
    packageId: v.string(),
    name: v.string(),
    desc: v.string(),
    daily: v.number(),
    loanMax: v.number(),
    regFee: v.number(),
    durationDays: v.number(),
    popular: v.optional(v.boolean()),
    order: v.number(),
    flexibleDaily: v.optional(v.boolean()),
    interestRatePercent: v.optional(v.number()),
    interestUnlockDays: v.optional(v.number()),
  }).index("byPackageId", ["packageId"]),
});
