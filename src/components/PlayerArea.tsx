
import { useEffect, useState } from 'react'
import type { FormEvent, ChangeEvent } from 'react'

import {
  Flame,
  UserRound,
  LogOut,
  Save,
  Camera,
  Layers,
  CalendarDays,
  Trophy,
  LoaderCircle,
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react'

import { useAuth } from '../contexts/AuthContext'
import { supabase } from '../lib/supabase'

import '../styles/PlayerArea.css'

// ==========================================
// RED ROC LEAGUE - PLAYER PLATFORM
// ==========================================

type PlayerDetails = {
  user_id: string
  first_name: string
  last_name: string
  nickname: string
  bandai_id: string | null
  avatar_path: string | null
}

type PlayerAreaProps = {
  onOpenDeckBuilder: () => void
  onOpenTournaments: () => void
  onOpenLeaderboard: () => void
}

function getErrorMessage(error: unknown) {
  if (
    typeof error === 'object' &&
    error !== null &&
    'message' in error
  ) {
    return String(error.message)
  }

  return 'An unexpected error occurred.'
}

function isCompleteProfile(profile: PlayerDetails | null) {
  return Boolean(
    profile &&
    profile.first_name.trim() &&
    profile.last_name.trim() &&
    profile.nickname.trim().length >= 2 &&
    profile.bandai_id?.trim() &&
    profile.avatar_path?.trim()
  )
}

// ==========================================
// PLAYER AREA
// ==========================================

function PlayerArea({
  onOpenDeckBuilder,
  onOpenTournaments,
  onOpenLeaderboard,
}: PlayerAreaProps) {
  const {
    user,
    loading,
    signInWithGoogle,
    signOut,
  } = useAuth()

  const [profile, setProfile] =
    useState<PlayerDetails | null>(null)

  const [firstName, setFirstName] = useState('')
  const [lastName, setLastName] = useState('')
  const [nickname, setNickname] = useState('')
  const [bandaiId, setBandaiId] = useState('')

  const [avatarPath, setAvatarPath] = useState('')
  const [avatarUrl, setAvatarUrl] = useState('')
  const [avatarPreview, setAvatarPreview] = useState('')

  const [avatarFile, setAvatarFile] =
    useState<File | null>(null)

  const [editing, setEditing] = useState(false)
  const [profileLoading, setProfileLoading] = useState(true)
  const [profileLoadFailed, setProfileLoadFailed] = useState(false)
  const [refreshKey, setRefreshKey] = useState(0)

  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const userId = user?.id

  // ==========================================
  // PROFILE VALIDATION
  // ==========================================

  const profileComplete = isCompleteProfile(profile)

  const formValid = Boolean(
    firstName.trim().length >= 1 &&
    firstName.trim().length <= 80 &&
    lastName.trim().length >= 1 &&
    lastName.trim().length <= 80 &&
    nickname.trim().length >= 2 &&
    nickname.trim().length <= 30 &&
    bandaiId.trim().length > 0 &&
    (avatarFile || avatarPath)
  )

  // ==========================================
  // LOAD PLAYER PROFILE
  // ==========================================

  useEffect(() => {
    let cancelled = false

    setProfile(null)
    setFirstName('')
    setLastName('')
    setNickname('')
    setBandaiId('')
    setAvatarPath('')
    setAvatarUrl('')
    setAvatarFile(null)
    setNotice('')
    setError('')
    setEditing(false)
    setProfileLoadFailed(false)

    async function loadProfile() {
      if (!userId) {
        setProfileLoading(false)
        return
      }

      setProfileLoading(true)

      try {
        const { data, error } = await supabase
          .from('player_details')
          .select('*')
          .eq('user_id', userId)
          .maybeSingle()

        if (error) throw error
        if (cancelled) return

        if (data) {
          const player = data as PlayerDetails

          setProfile(player)
          setFirstName(player.first_name)
          setLastName(player.last_name)
          setNickname(player.nickname)
          setBandaiId(player.bandai_id ?? '')
          setAvatarPath(player.avatar_path ?? '')
          setEditing(!isCompleteProfile(player))

          if (player.avatar_path) {
            const { data: signed, error: signedError } =
              await supabase.storage
                .from('player-avatars')
                .createSignedUrl(player.avatar_path, 3600)

            if (!cancelled) {
              setAvatarUrl(signed?.signedUrl ?? '')

              if (signedError) {
                setNotice(
                  'Profile picture unavailable. You can upload a replacement.'
                )
              }
            }
          }
        } else {
          const { data: authData } =
            await supabase.auth.getUser()

          if (cancelled) return

          const metadata =
            authData.user?.user_metadata ?? {}

          setFirstName(
            typeof metadata.given_name === 'string'
              ? metadata.given_name
              : ''
          )

          setLastName(
            typeof metadata.family_name === 'string'
              ? metadata.family_name
              : ''
          )

          setEditing(true)
        }
      } catch (err) {
        if (!cancelled) {
          setError(getErrorMessage(err))
          setProfileLoadFailed(true)
        }
      } finally {
        if (!cancelled) {
          setProfileLoading(false)
        }
      }
    }

    void loadProfile()

    return () => {
      cancelled = true
    }
  }, [userId, refreshKey])

  // ==========================================
  // AVATAR PREVIEW
  // ==========================================

  useEffect(() => {
    if (!avatarFile) {
      setAvatarPreview('')
      return
    }

    const previewUrl =
      URL.createObjectURL(avatarFile)

    setAvatarPreview(previewUrl)

    return () => {
      URL.revokeObjectURL(previewUrl)
    }
  }, [avatarFile])

  // ==========================================
  // GOOGLE LOGIN
  // ==========================================

  async function handleGoogleLogin() {
    setBusy(true)
    setError('')

    try {
      await signInWithGoogle()
    } catch (err) {
      setError(getErrorMessage(err))
      setBusy(false)
    }
  }

  // ==========================================
  // AVATAR SELECTION
  // ==========================================

  function handleAvatarSelection(
    event: ChangeEvent<HTMLInputElement>
  ) {
    const file = event.target.files?.[0]

    if (!file) return

    setError('')
    setNotice('')

    const allowedTypes = [
      'image/jpeg',
      'image/png',
      'image/webp',
    ]

    if (!allowedTypes.includes(file.type)) {
      setError(
        'Select a JPG, PNG or WebP image.'
      )

      event.target.value = ''
      return
    }

    if (file.size > 2 * 1024 * 1024) {
      setError(
        'Profile picture must be smaller than 2 MB.'
      )

      event.target.value = ''
      return
    }

    setAvatarFile(file)
  }

  // ==========================================
  // SAVE PLAYER PROFILE
  // ==========================================

  async function saveProfile(
    event: FormEvent<HTMLFormElement>
  ) {
    event.preventDefault()

    if (!user || busy) return

    setError('')
    setNotice('')

    if (!formValid) {
      setError(
        'Complete all required fields before saving your profile.'
      )
      return
    }

    setBusy(true)

    let uploadedAvatarPath = ''
    let profileSaved = false

    try {
      const cleanFirstName = firstName.trim()
      const cleanLastName = lastName.trim()
      const cleanNickname = nickname.trim()
      const cleanBandaiId = bandaiId.trim()

      if (
        !cleanFirstName ||
        !cleanLastName ||
        cleanNickname.length < 2
      ) {
        throw new Error(
          'Complete all required player information.'
        )
      }

      if (!cleanBandaiId) {
        throw new Error(
          'Your Bandai TCG+ ID is required.'
        )
      }

      if (!avatarFile && !avatarPath) {
        throw new Error(
          'A profile picture is required.'
        )
      }

      let newAvatarPath = avatarPath

      // ======================================
      // UPLOAD PROFILE PICTURE
      // ======================================

      if (avatarFile) {
        const extension =
          avatarFile.type === 'image/png'
            ? 'png'
            : avatarFile.type === 'image/webp'
              ? 'webp'
              : 'jpg'

        newAvatarPath =
          `${user.id}/${crypto.randomUUID()}.${extension}`

        const { error: uploadError } =
          await supabase.storage
            .from('player-avatars')
            .upload(newAvatarPath, avatarFile, {
              contentType: avatarFile.type,
              upsert: false,
            })

        if (uploadError) {
          throw uploadError
        }

        uploadedAvatarPath = newAvatarPath
      }

      // ======================================
      // DATABASE PROFILE
      // ======================================

      const values = {
        user_id: user.id,
        first_name: cleanFirstName,
        last_name: cleanLastName,
        nickname: cleanNickname,
        bandai_id: cleanBandaiId,
        avatar_path: newAvatarPath,
      }

      const { data, error: saveError } =
        await supabase
          .from('player_details')
          .upsert(values, {
            onConflict: 'user_id',
          })
          .select()
          .single()

      if (saveError) {
        if (saveError.code === '23505') {
          const message =
            `${saveError.message} ${saveError.details ?? ''}`
              .toLowerCase()

          if (
            message.includes('bandai_id') ||
            message.includes('bandai')
          ) {
            throw new Error(
              'This Bandai TCG+ ID is already associated with another player.'
            )
          }

          if (message.includes('nickname')) {
            throw new Error(
              'This nickname is already taken.'
            )
          }

          throw new Error(
            'The nickname or Bandai TCG+ ID is already registered.'
          )
        }

        throw saveError
      }

      profileSaved = true

      // ======================================
      // UPDATE LOCAL PROFILE STATE
      // ======================================

      setProfile(data as PlayerDetails)
      setFirstName(cleanFirstName)
      setLastName(cleanLastName)
      setNickname(cleanNickname)
      setBandaiId(cleanBandaiId)
      setAvatarPath(newAvatarPath)
      setEditing(false)

      // ======================================
      // UPDATE AVATAR
      // ======================================

      let avatarWarning = false

      if (newAvatarPath !== avatarPath) {
        const { data: signed, error: signedError } =
          await supabase.storage
            .from('player-avatars')
            .createSignedUrl(newAvatarPath, 3600)

        setAvatarUrl(signed?.signedUrl ?? '')

        if (signedError) {
          avatarWarning = true
        }

        if (avatarPath) {
          await supabase.storage
            .from('player-avatars')
            .remove([avatarPath])
        }
      }

      setAvatarFile(null)

      setNotice(
        avatarWarning
          ? 'Profile saved. Reload the page if your picture is not visible.'
          : 'Profile saved successfully. Welcome to the Red Roc League!'
      )
    } catch (err) {
      if (uploadedAvatarPath && !profileSaved) {
        await supabase.storage
          .from('player-avatars')
          .remove([uploadedAvatarPath])
      }

      setError(getErrorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  // ==========================================
  // CANCEL PROFILE EDITING
  // ==========================================

  function cancelEditing() {
    if (!profile) return

    setFirstName(profile.first_name)
    setLastName(profile.last_name)
    setNickname(profile.nickname)
    setBandaiId(profile.bandai_id ?? '')
    setAvatarPath(profile.avatar_path ?? '')
    setAvatarFile(null)

    setError('')
    setNotice('')
    setEditing(false)
  }

  // ==========================================
  // LOGOUT
  // ==========================================

  async function handleLogout() {
    setBusy(true)
    setError('')

    try {
      await signOut()
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  // ==========================================
  // LOADING SCREEN
  // ==========================================

  if (loading || (user && profileLoading)) {
    return (
      <section className="content-section pa-section">
        <div className="pa-loading">
          <LoaderCircle
            className="pa-spinner"
            size={36}
          />

          Loading Player Area...
        </div>
      </section>
    )
  }

  // ==========================================
  // GUEST AUTHENTICATION SCREEN
  // ==========================================

  if (!user) {
    return (
      <section className="content-section pa-section">

        <div className="pa-auth-card">

          <Flame
            className="pa-flame"
            size={52}
          />

          <div className="pa-eyebrow">
            OFFICIAL PLAYER PLATFORM
          </div>

          <h2>
            JOIN THE <span>LEAGUE.</span>
          </h2>

          <p>
            Your decks. Your profile. Your legacy.
          </p>

          <div className="pa-auth-divider" />

          <button
            className="pa-google-button"
            disabled={busy}
            onClick={handleGoogleLogin}
          >

            <svg
              viewBox="0 0 48 48"
              width="22"
              height="22"
              aria-hidden="true"
            >
              <path
                fill="#EA4335"
                d="M24 9.5c3.54 0 6.71 1.22 9.2 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
              />

              <path
                fill="#4285F4"
                d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.25 5.48-4.78 7.18l7.73 6C44.41 38.04 46.98 31.84 46.98 24.55z"
              />

              <path
                fill="#FBBC05"
                d="M10.53 28.59A14.41 14.41 0 0 1 9.75 24c0-1.59.27-3.13.78-4.59l-7.98-6.19A23.96 23.96 0 0 0 0 24c0 3.88.93 7.55 2.56 10.78z"
              />

              <path
                fill="#34A853"
                d="M24 48c6.48 0 11.93-2.13 15.89-5.8l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
              />
            </svg>

            {busy
              ? 'Connecting...'
              : 'Continue with Google'}

          </button>

          {error && (
            <div className="pa-error">
              {error}
            </div>
          )}

          <div className="pa-benefits">

            <div>
              <Layers size={20} />
              Save your decks online
            </div>

            <div>
              <CalendarDays size={20} />
              Register for league tournaments
            </div>

            <div>
              <Trophy size={20} />
              Build your competitive legacy
            </div>

          </div>

          <small className="pa-security">
            <ShieldCheck size={15} />
            Secure authentication powered by Google
          </small>

        </div>

      </section>
    )
  }

  // ==========================================
  // PROFILE LOAD ERROR
  // ==========================================

  if (profileLoadFailed) {
    return (
      <section className="content-section pa-section">

        <div className="pa-profile-card">

          <h3>UNABLE TO LOAD YOUR PROFILE</h3>

          <div className="pa-error">
            {error}
          </div>

          <div className="pa-form-actions">

            <button
              className="pa-primary-button"
              onClick={() =>
                setRefreshKey(key => key + 1)
              }
            >
              Retry
            </button>

            <button
              className="pa-outline-button"
              onClick={handleLogout}
              disabled={busy}
            >
              <LogOut size={17} />
              Log Out
            </button>

          </div>

        </div>

      </section>
    )
  }

  // ==========================================
  // AUTHENTICATED PLAYER AREA
  // ==========================================

  return (
    <section className="content-section pa-section">

      <div className="section-heading">

        <div className="eyebrow">
          <UserRound size={17} />
          RED ROC PLAYER PLATFORM
        </div>

        <h2>
          PLAYER <span>AREA</span>
        </h2>

        <p>
          Your personal competitive dashboard.
        </p>

      </div>

      {/* STATUS MESSAGES */}

      {error && (
        <div className="pa-error" role="alert">
          {error}
        </div>
      )}

      {notice && (
        <div className="pa-notice" role="status">
          {notice}
        </div>
      )}

      {!profileComplete && (
        <div className="pa-error">

          <AlertCircle size={17} />

          {' '}

          Complete all mandatory fields to activate
          your Red Roc League player profile.

        </div>
      )}

      {/* PLAYER PROFILE */}

      <div className="pa-profile-card">

        <div className="pa-profile-header">

          <div className="pa-avatar">

            {avatarPreview || avatarUrl ? (
              <img
                src={avatarPreview || avatarUrl}
                alt="Player avatar"
              />
            ) : (
              <UserRound size={44} />
            )}

          </div>

          <div className="pa-profile-info">

            <span className="pa-eyebrow">
              RED ROC LEAGUE PLAYER
            </span>

            <h2>
              {profile?.nickname ?? 'New Player'}
            </h2>

            <p>{user.email}</p>

            <small className="pa-verified">

              <ShieldCheck size={15} />

              Google Account

            </small>

            {profileComplete && (
              <small className="pa-verified">

                <CheckCircle2 size={15} />

                Player Profile Completed

              </small>
            )}

          </div>

          <button
            className="pa-outline-button"
            onClick={handleLogout}
            disabled={busy}
          >
            <LogOut size={17} />
            Log Out
          </button>

        </div>

        {/* PROFILE FORM */}

        {editing || !profileComplete ? (

          <form
            className="pa-form"
            onSubmit={saveProfile}
          >

            <h3>
              {profileComplete
                ? 'EDIT YOUR PROFILE'
                : 'COMPLETE YOUR PLAYER PROFILE'}
            </h3>

            <p className="pa-muted">
              All fields marked with * are mandatory.
            </p>

            <br />

            <div className="pa-form-grid">

              {/* FIRST NAME */}

              <label>

                First Name *

                <input
                  type="text"
                  value={firstName}
                  onChange={e =>
                    setFirstName(e.target.value)
                  }
                  placeholder="Enter your first name"
                  maxLength={80}
                  required
                  disabled={busy}
                  autoComplete="given-name"
                />

              </label>

              {/* LAST NAME */}

              <label>

                Last Name *

                <input
                  type="text"
                  value={lastName}
                  onChange={e =>
                    setLastName(e.target.value)
                  }
                  placeholder="Enter your last name"
                  maxLength={80}
                  required
                  disabled={busy}
                  autoComplete="family-name"
                />

              </label>

              {/* NICKNAME */}

              <label>

                Player Nickname *

                <input
                  type="text"
                  value={nickname}
                  onChange={e =>
                    setNickname(e.target.value)
                  }
                  placeholder="Your competitive nickname"
                  minLength={2}
                  maxLength={30}
                  required
                  disabled={busy}
                  autoComplete="nickname"
                />

              </label>

              {/* BANDAI TCG+ ID */}

              <label>

                Bandai TCG+ ID *

                <input
                  type="text"
                  value={bandaiId}
                  onChange={e =>
                    setBandaiId(e.target.value)
                  }
                  placeholder="Enter your Bandai TCG+ ID"
                  required
                  disabled={busy}
                  autoComplete="off"
                />

              </label>

            </div>

            {/* PROFILE PICTURE */}

            <label className="pa-upload">

              {avatarFile || avatarPath ? (
                <CheckCircle2 size={20} />
              ) : (
                <Camera size={20} />
              )}

              <span>
                {avatarFile
                  ? avatarFile.name
                  : avatarPath
                    ? 'Change Profile Picture'
                    : 'Choose Profile Picture *'}
              </span>

              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handleAvatarSelection}
                disabled={busy}
              />

            </label>

            <small className="pa-muted">

              Required — JPG, PNG or WebP — Maximum 2 MB

            </small>

            {/* FORM VALIDATION */}

            {!formValid && (
              <small className="pa-muted">

                Complete your player information,
                Bandai TCG+ ID and profile picture
                to unlock Save Profile.

              </small>
            )}

            {/* SAVE BUTTON */}

            <div className="pa-form-actions">

              <button
                className="pa-primary-button"
                type="submit"
                disabled={busy || !formValid}
              >

                {busy ? (
                  <LoaderCircle
                    className="pa-spinner"
                    size={18}
                  />
                ) : (
                  <Save size={18} />
                )}

                {busy
                  ? 'Saving...'
                  : profileComplete
                    ? 'Update Profile'
                    : 'Complete Registration'}

              </button>

              {profileComplete && (
                <button
                  type="button"
                  className="pa-outline-button"
                  onClick={cancelEditing}
                  disabled={busy}
                >
                  Cancel
                </button>
              )}

            </div>

          </form>

        ) : (

          <div className="pa-profile-details">

            <div>

              <small>PLAYER NAME</small>

              <strong>
                {profile?.first_name}{' '}
                {profile?.last_name}
              </strong>

            </div>

            <div>

              <small>NICKNAME</small>

              <strong>
                {profile?.nickname}
              </strong>

            </div>

            <div>

              <small>BANDAI TCG+ ID</small>

              <strong>
                {profile?.bandai_id}
              </strong>

            </div>

            <button
              className="pa-outline-button"
              onClick={() => setEditing(true)}
            >
              Edit Profile
            </button>

          </div>

        )}

      </div>

      {/* PLAYER DASHBOARD */}

      {profileComplete && (

        <div className="pa-dashboard">

          <button
            className="pa-dashboard-card"
            onClick={onOpenDeckBuilder}
          >

            <Layers size={32} />

            <h3>MY DECKLISTS</h3>

            <p>
              Build and manage your One Piece Card Game decks.
            </p>

          </button>

          <button
            className="pa-dashboard-card"
            onClick={onOpenTournaments}
          >

            <CalendarDays size={32} />

            <h3>TOURNAMENTS</h3>

            <p>
              Discover upcoming Red Roc League events.
            </p>

          </button>

          <button
            className="pa-dashboard-card"
            onClick={onOpenLeaderboard}
          >

            <Trophy size={32} />

            <h3>LEADERBOARD</h3>

            <p>
              Follow your competitive journey.
            </p>

          </button>

        </div>

      )}

    </section>
  )
}

export default PlayerArea
