import slugify from "slugify";
import { AuthenticatedContext, toPublicInstitute, PublicInstituteInfo } from "./auth";
import { InstituteModel, UserModel } from "./models";
import { ApiError } from "./errors";
import { logger } from "./logger";
import {
  InstituteProfileUpdateInput,
  OnboardingCompleteInput,
} from "./validation";

// ── Helpers ────────────────────────────────────────────────────────────────────

function slugifyInstituteName(name: string): string {
  const base = slugify(name, {
    lower: true,
    strict: true,
    remove: /[*+~.()'"!:@,]/g,
  });
  return base.replace(/-+/g, "-").replace(/^-+|-+$/g, "").slice(0, 56);
}

async function generateUniqueSlug(
  candidateName: string,
  excludeInstituteId: string
): Promise<string> {
  const base = slugifyInstituteName(candidateName);
  if (!base) {
    throw ApiError.BadRequest(
      "Institute name could not be converted to a valid slug."
    );
  }

  // Check if slug is already taken by another institute
  const existingCount = await InstituteModel.countDocuments({
    slug: base,
    _id: { $ne: excludeInstituteId },
  })
    .exec();
  if (existingCount === 0) return base;

  let suffix = 2;
  while (true) {
    const candidate = `${base}-${suffix}`;
    const c = await InstituteModel.countDocuments({
      slug: candidate,
      _id: { $ne: excludeInstituteId },
    })
      .exec();
    if (c === 0) return candidate;
    suffix += 1;
    if (suffix > 9999) {
      throw ApiError.Internal("Could not allocate a unique institute slug.");
    }
  }
}

// ── Service Functions ──────────────────────────────────────────────────────────

/**
 * Get the current authenticated institute's profile.
 * The institute is always resolved from the authenticated membership,
 * never from a client-provided ID.
 */
export function getCurrentInstituteProfile(
  ctx: AuthenticatedContext
): PublicInstituteInfo {
  return toPublicInstitute(ctx.institute);
}

/**
 * Update the current authenticated institute's profile.
 * Only the fields provided in `data` are updated (partial update).
 * If the name changes, a new unique slug is generated.
 */
export async function updateCurrentInstituteProfile(
  ctx: AuthenticatedContext,
  data: InstituteProfileUpdateInput
): Promise<PublicInstituteInfo> {
  const instituteId = ctx.institute._id.toString();
  const updateFields: Record<string, unknown> = {};

  // If name is being changed, generate a new slug and check uniqueness
  if (data.name !== undefined && data.name !== ctx.institute.name) {
    updateFields.name = data.name.trim();
    updateFields.slug = await generateUniqueSlug(data.name, instituteId);
  }

  if (data.phone !== undefined) {
    updateFields.phone = data.phone.trim() || undefined;
  }
  if (data.supportEmail !== undefined) {
    updateFields.supportEmail = data.supportEmail.trim().toLowerCase() || undefined;
  }
  if (data.website !== undefined) {
    updateFields.website = data.website.trim() || undefined;
  }
  if (data.address !== undefined) {
    updateFields.address = data.address.trim() || undefined;
  }
  if (data.logoUrl !== undefined) {
    updateFields.logoUrl = data.logoUrl || "";
  }

  // Nothing to update
  if (Object.keys(updateFields).length === 0) {
    return toPublicInstitute(ctx.institute);
  }

  const updated = await InstituteModel.findByIdAndUpdate(
    instituteId,
    { $set: updateFields },
    { new: true, runValidators: true }
  ).exec();

  if (!updated) {
    throw ApiError.Internal("Could not update institute profile.");
  }

  logger.info("Institute profile updated", {
    instituteId,
    userId: ctx.user._id.toString(),
    fields: Object.keys(updateFields),
  });

  return toPublicInstitute(updated);
}

/**
 * Complete the institute onboarding.
 * Sets required profile fields and marks onboardingCompleted = true.
 * After this, the user can access the dashboard.
 */
export async function completeInstituteOnboarding(
  ctx: AuthenticatedContext,
  data: OnboardingCompleteInput
): Promise<PublicInstituteInfo> {
  const instituteId = ctx.institute._id.toString();

  // Generate new slug if name changed
  let newSlug: string | undefined;
  if (data.name !== ctx.institute.name) {
    newSlug = await generateUniqueSlug(data.name, instituteId);
  }

  const updateFields: Record<string, unknown> = {
    name: data.name.trim(),
    phone: data.phone.trim(),
    supportEmail: data.supportEmail.trim().toLowerCase(),
    address: data.address.trim(),
    onboardingCompleted: true,
  };

  if (data.website) {
    updateFields.website = data.website.trim();
  }
  if (data.logoUrl) {
    updateFields.logoUrl = data.logoUrl;
  }

  if (newSlug) {
    updateFields.slug = newSlug;
  }

  const updated = await InstituteModel.findByIdAndUpdate(
    instituteId,
    { $set: updateFields },
    { new: true, runValidators: true }
  ).exec();

  if (!updated) {
    throw ApiError.Internal("Could not complete onboarding.");
  }

  // Also persist the phone number on the owner's UserModel so it shows
  // up in super-admin and anywhere else that reads user.phone directly.
  await UserModel.findByIdAndUpdate(
    ctx.user._id,
    { $set: { phone: data.phone.trim() } },
    { runValidators: false }
  ).exec();

  logger.info("Institute onboarding completed", {
    instituteId,
    userId: ctx.user._id.toString(),
    slug: updated.slug,
  });

  return toPublicInstitute(updated);
}
