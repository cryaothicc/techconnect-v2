import { describe, expect, test } from 'bun:test';
import {
  inspectExternalLinks,
  isAnnouncementActive,
  moderateTaglishText,
  Resource,
  StudyPost,
} from './community';

const now = new Date('2026-12-29T12:00:00Z');

describe('Resource domain', () => {
  test('starts pending with zero downloads and blocks self-approval', () => {
    const resource = Resource.submit({
      id: 'res-1',
      uploaderId: 'student-1',
      subjectId: 'sub-1',
      title: 'Calculus Reviewer',
      description: 'Derivatives summary',
      originalFilename: 'calc.pdf',
      storageObjectKey: '11111111-1111-4111-8111-111111111111.pdf',
      mimeType: 'application/pdf',
      sizeBytes: 1024,
    });
    expect(resource.data.moderationStatus).toBe('pending');
    expect(resource.data.downloadCount).toBe(0);
    expect(() => resource.review('student-1', 'approved', now)).toThrow();
    const approved = resource.review('admin-1', 'approved', now);
    expect(approved.data.moderationStatus).toBe('approved');
    expect(approved.data.reviewedBy).toBe('admin-1');
  });
});

describe('Announcements', () => {
  test('respects publishedAt and expiresAt bounds', () => {
    expect(
      isAnnouncementActive(
        {
          publishedAt: new Date('2026-12-29T11:00:00Z'),
          expiresAt: new Date('2026-12-29T13:00:00Z'),
        },
        now,
      ),
    ).toBe(true);
    expect(
      isAnnouncementActive(
        {
          publishedAt: new Date('2026-12-29T11:00:00Z'),
          expiresAt: now,
        },
        now,
      ),
    ).toBe(false);
    expect(
      isAnnouncementActive(
        {
          publishedAt: new Date('2026-12-29T13:00:00Z'),
          expiresAt: null,
        },
        now,
      ),
    ).toBe(false);
  });
});

describe('Subject Commons links, Taglish moderation, and accepted answer', () => {
  test('allowlists educational domains and warns on off-platform links', () => {
    const safe = inspectExternalLinks(
      'Check https://github.com/org/repo and https://docs.google.com/document/d/1 and https://youtu.be/abc',
    );
    expect(safe.hasOffPlatformWarning).toBe(false);
    expect(safe.unallowlistedHosts).toEqual([]);

    const allowMore = inspectExternalLinks(
      'Also https://www.figma.com/file/1 https://stackoverflow.com/questions/1 https://drive.google.com/file/d/1 https://www.canva.com/design/1',
    );
    expect(allowMore.hasOffPlatformWarning).toBe(false);

    const warned = inspectExternalLinks(
      'Message me at https://random-chat.example.org/join',
    );
    expect(warned.hasOffPlatformWarning).toBe(true);
    expect(warned.unallowlistedHosts).toEqual(['random-chat.example.org']);
  });

  test('keeps normal Taglish academic help clean while flagging solicitation/cheating for review', () => {
    expect(
      moderateTaglishText(
        'Pa-help po sa SQL joins! Hindi ko gets kung bakit null yung right table.',
      ),
    ).toBe('approved');
    expect(
      moderateTaglishText(
        'Salamat po! Ang galing ng reviewer pack, nakatulong sa midterm.',
      ),
    ).toBe('approved');
    expect(
      moderateTaglishText(
        'PM me on telegram @cheatservice for paid exam answers',
      ),
    ).toBe('flagged');
  });

  test('requires honor code confirmation and restricts accepting answer to post author', () => {
    expect(() =>
      StudyPost.create(
        {
          id: 'post-1',
          subjectId: 'sub-1',
          authorId: 'learner-1',
          postType: 'question',
          title: 'How do pointers work?',
          body: 'Need help understanding dereferencing.',
          honorConfirmed: false,
        },
        now,
      ),
    ).toThrow();

    const post = StudyPost.create(
      {
        id: 'post-1',
        subjectId: 'sub-1',
        authorId: 'learner-1',
        postType: 'question',
        title: 'How do pointers work?',
        body: 'Need help understanding dereferencing.',
        honorConfirmed: true,
      },
      now,
    );
    expect(post.data.moderationStatus).toBe('approved');
    expect(() => post.acceptReply('stranger', 'reply-1', 'tutor-1')).toThrow();
    expect(() =>
      post.acceptReply('learner-1', 'reply-1', 'learner-1'),
    ).toThrow();
    const accepted = post.acceptReply('learner-1', 'reply-1', 'tutor-1');
    expect(accepted.data.acceptedReplyId).toBe('reply-1');
  });
});
