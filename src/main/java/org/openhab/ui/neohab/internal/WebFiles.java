/*
 * Copyright (c) 2026 neohab contributors
 *
 * See the NOTICE file(s) distributed with this work for additional
 * information.
 *
 * This program and the accompanying materials are made available under the
 * terms of the Eclipse Public License 2.0 which is available at
 * http://www.eclipse.org/legal/epl-2.0
 *
 * SPDX-License-Identifier: EPL-2.0
 */
package org.openhab.ui.neohab.internal;

import org.eclipse.jdt.annotation.NonNullByDefault;
import org.eclipse.jdt.annotation.Nullable;

/**
 * Which bundle entry a request for the web app is answered from, for {@link NeohabJakartaFileFilter}.
 *
 * @author Jon Sands - Initial contribution
 */
@NonNullByDefault
final class WebFiles {

    private static final String PREFIX = NeohabTile.RESOURCE_PATH + "/";

    private WebFiles() {
    }

    /**
     * The entry under {@code web/} for a decoded request path such as {@code /neohab/icons/mdi/sofa.svg}, or
     * null for anything this should leave to the whiteboard: a folder, a path outside the app, or one with a
     * segment that is empty, a dot or two, or that holds a backslash or a control character.
     */
    static @Nullable String entryFor(String path) {
        if (!path.startsWith(PREFIX)) {
            return null;
        }
        String rest = path.substring(PREFIX.length());
        if (rest.isEmpty()) {
            return "web/index.html";
        }
        if (rest.endsWith("/")) {
            return null;
        }
        for (String segment : rest.split("/", -1)) {
            if (segment.isEmpty() || ".".equals(segment) || "..".equals(segment)) {
                return null;
            }
        }
        for (int i = 0; i < rest.length(); i++) {
            char c = rest.charAt(i);
            if (c < 0x20 || c == 0x7f || c == '\\') {
                return null;
            }
        }
        return "web/" + rest;
    }

    /**
     * Whether a conditional GET can be answered 304. HTTP has If-None-Match win over If-Modified-Since, and
     * no ETag is sent from here, so a request carrying one always gets the file.
     */
    static boolean notModified(@Nullable String ifNoneMatch, long ifModifiedSince, long lastModified) {
        return ifNoneMatch == null && ifModifiedSince >= 0 && lastModified / 1000 <= ifModifiedSince / 1000;
    }
}
